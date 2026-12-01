# WhatsApp, as metadata

Life is short can know what's going on in your WhatsApp without keeping your messages: who's waiting on a reply from you, who you're waiting on, what you promised and by when, and what's coming up. Claude reads it through the connector you already use (`whatsapp_rundown` and two more tools), the morning plan takes it in, and two automations put **"Reply to …"** and **"Promised …"** tasks in your planner, ticking the first off by itself when you reply.

- [Why not just use the WhatsApp MCP server?](#why-not-just-use-the-whatsapp-mcp-server)
- [How it works](#how-it-works)
- [What's sent: three levels](#whats-sent-three-levels)
- [Set it up](#set-it-up)
- [The config](#the-config)
- [Ask Claude](#ask-claude)
- [The automations](#the-automations)
- [Other bridges: NDJSON](#other-bridges-ndjson)
- [How it's locked down](#how-its-locked-down)
- [Turn it off, or forget it all](#turn-it-off-or-forget-it-all)
- [When something's wrong](#when-somethings-wrong)

## Why not just use the WhatsApp MCP server?

You can, on that one computer. A WhatsApp MCP server such as [whatsapp-mcp](https://github.com/lharries/whatsapp-mcp) runs on your machine over stdio, so Claude Desktop or Claude Code there can use it once it's in their MCP config. It falls short in four ways:

- **Only on that computer.** claude.ai, the phone app and scheduled tasks run on Anthropic's servers and can't reach `localhost`.
- **Only when asked.** It answers a tool call; nothing notices that a friend has waited six hours, or that you promised something for Friday.
- **All or nothing.** Its tools hand Claude the messages themselves, from any chat.
- **No memory.** Nothing builds up over days, so nothing can say "you usually reply to Rahul within an hour, and it's been a day".

So the collector does the reading on your computer, keeps only what each message *is* and what it *carries*, and sends that to your own Life is short, where it's kept, rolled up per chat and turned into tasks.

## How it works

```mermaid
flowchart LR
    Phone["WhatsApp on your phone"] -->|linked device| Bridge["The bridge on your computer<br/>(whatsapp-bridge, store/messages.db)"]
    Bridge -->|read-only| Collector["scripts/whatsapp/collect.mjs<br/>L1 + L2 worked out here,<br/>words dropped"]
    Collector -->|"HTTPS, its own key<br/>POST /api/whatsapp/ingest"| App["Life is short<br/>(lib/server/whatsapp.ts)"]
    App --> DB[("Supabase<br/>private.wa_*")]
    App -->|automations| Tasks["Reply to … · Promised …<br/>in your planner"]
    DB -->|"whatsapp_rundown,<br/>whatsapp_chats, whatsapp_chat"| Claude["Claude: claude.ai,<br/>phone, desktop, Code"]
```

1. The bridge (the Go half of whatsapp-mcp, which prints each message in its terminal as it arrives) keeps every message in `whatsapp-bridge/store/messages.db`.
2. The collector reads that database **read-only**, every 15 seconds, from where it last got to. For each message it works out the metadata and the signals, drops the words, and writes the result to an outbox on disk (`~/.life-is-short/whatsapp/outbox.jsonl`).
3. It posts the outbox in batches of up to 500 to `/api/whatsapp/ingest` with its own key. If the app can't be reached, the outbox waits, and nothing is lost. Every 5 minutes it sends an empty batch, so the automations look again as time passes.
4. The app stores the batch (`supabase/migrations/0013_whatsapp.sql`), works out each chat's state (who spoke last, what came in since your last reply and what it carried), and runs the automations.
5. Claude reads it through the connector at `/mcp`, read-only.

## What's sent: three levels

**L1, metadata.** Always on. For each message:

| Field | What it is |
|---|---|
| `chat` | The chat as a key, `c_` and 16 hex characters: an HMAC of its WhatsApp id under a secret that never leaves your computer. Never the phone number. |
| `kind` | `dm`, `group`, `broadcast` or `channel`. Status updates are never sent. |
| `title` | The chat's name, or for a one-to-one chat your contact's name for them. Never a phone number. Off with `levels.names: false`. |
| `at`, `dir` | When, and which way: `in` or `out`. |
| `sender`, `sender_name` | In a group, who wrote it, as a key and a name. |
| `type` | `text`, `image`, `video`, `audio`, `document` and so on. Never the file, its name or its link. |
| `chars`, `words` | How long it is. |

**L2, signals.** On by default (`levels.signals`). They're worked out on your computer from the words, which then go no further. English and Hinglish:

| Signal | For example |
|---|---|
| `question` | *Did you get the contract?* · *tum aa rahe ho kya* |
| `ask` | *Can you send the deck* · *pls* · *let me know* · *bhej do* · *batao* |
| `commitment` | *I'll send it tomorrow* · *will check* · *on it* · *kal bhej dunga* · *karta hoon* |
| `time` | *tomorrow*, *by Friday*, *5pm*, *12/12*, *3rd Jan*, *next week*, *kal* |
| `money` | *₹5,000*, *Rs 500*, *2.5 lakh*, *invoice*, *UPI*, *payment* |
| `link` | A URL (the URL itself isn't sent) |
| `urgent` | *urgent*, *asap*, *jaldi*, *!!* |
| `meeting` | *call*, *meet*, *zoom*, a Google Meet link |
| `thanks` | *ok*, *thanks*, *done*, *👍*: nothing left to answer |
| `greeting` | *hi*, *good morning* |
| `mention` | You were @-mentioned (only sources that know it: see [NDJSON](#other-bridges-ndjson)) |

With a `time` signal comes **`due`**: the day it points to, read in your time zone from when the message was sent (*tomorrow* on a Saturday night is Sunday). Dates are read day first (`dateOrder: "DMY"`, so 12/01 is 12 January); set `"MDY"` if you write them month first. *Kal* and *parso* count as the future only in a promise or an ask, since they also mean yesterday.

**L3, excerpts.** Off until you list chats in `levels.excerpts`. Then, from those chats only, a message carrying a question, an ask, a promise, a day, money, urgency, a call or a mention also carries its first 280 characters, so Claude can say *what* Rahul asked. The server drops words from any chat that isn't listed too, whatever the collector sends.

**Never sent:** message text (outside excerpts), phone numbers and WhatsApp ids, message ids, media and file names, links, status updates, your contacts list. `collect.mjs check` shows the newest message exactly as it would go out, and `run --dry-run` prints every batch.

## Set it up

You need:

- **The bridge, running.** whatsapp-mcp's `whatsapp-bridge` (`go run main.go`, scanned with your phone once). The collector reads its `store/messages.db`, and its `store/whatsapp.db` for contact names.
- **Node.js 22.13 or newer** on that computer (`node --version`), for its built-in SQLite. No npm packages.
- **Life is short online, with Claude connected:** Supabase, `MCP_SERVER_KEY` and `APP_URL` set ([Connect Claude](setup.md#8-connect-claude-optional)). The collector uses the same server key, so there's no new variable to set.

Then:

1. **Run the migration.** In the Supabase SQL editor, run [`supabase/migrations/0013_whatsapp.sql`](../supabase/migrations/0013_whatsapp.sql), on the primary and on the backup (the weekly check compares the connector functions between them).

2. **Make the collector's key**, on the computer with the bridge, from a copy of this repo:

   ```sh
   node scripts/whatsapp/collect.mjs init --server https://<your-domain> --bridge ~/whatsapp-mcp
   ```

   `--bridge` is the whatsapp-mcp folder, its `whatsapp-bridge` folder or `messages.db` itself; without it, the usual places are tried. It writes `~/.life-is-short/whatsapp/config.json`, readable only by you, with a new key in it, and prints one line of SQL.

3. **Give the database the key's sha256**: run that line in the SQL editor, on the primary only. It looks like this:

   ```sql
   select private.set_whatsapp_key_hash('<64 hex characters>');
   ```

   `node scripts/whatsapp/collect.mjs key` prints it again.

4. **Look over the config** ([below](#the-config)): chats to skip, chats that may send excerpts, the automations.

5. **Check, try, start:**

   ```sh
   node scripts/whatsapp/collect.mjs check
   ```

   ```sh
   node scripts/whatsapp/collect.mjs run --dry-run --once
   ```

   ```sh
   node scripts/whatsapp/collect.mjs run
   ```

   `check` says what it found in the bridge, shows one message as it would be sent, and makes sure the server takes the key. `--dry-run` prints the batches and sends nothing. The first real run goes back `backfillDays` (7); after that, only what's new.

6. **Keep it running.** It's one long-running process. Run it beside the bridge in a terminal, or let your computer start it:

   <details>
   <summary>macOS: a LaunchAgent</summary>

   Save as `~/Library/LaunchAgents/com.lifeisshort.whatsapp.plist`, with your paths:

   ```xml
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0"><dict>
     <key>Label</key><string>com.lifeisshort.whatsapp</string>
     <key>ProgramArguments</key><array>
       <string>/opt/homebrew/bin/node</string>
       <string>/Users/you/life-is-short/scripts/whatsapp/collect.mjs</string>
       <string>run</string>
     </array>
     <key>RunAtLoad</key><true/>
     <key>KeepAlive</key><true/>
     <key>StandardErrorPath</key><string>/Users/you/.life-is-short/whatsapp/collector.log</string>
   </dict></plist>
   ```

   ```sh
   launchctl load ~/Library/LaunchAgents/com.lifeisshort.whatsapp.plist
   ```

   </details>

   <details>
   <summary>Linux: a systemd user service</summary>

   Save as `~/.config/systemd/user/lis-whatsapp.service`:

   ```ini
   [Unit]
   Description=Life is short WhatsApp collector

   [Service]
   ExecStart=/usr/bin/node %h/life-is-short/scripts/whatsapp/collect.mjs run
   Restart=always

   [Install]
   WantedBy=default.target
   ```

   ```sh
   systemctl --user enable --now lis-whatsapp
   ```

   </details>

## The config

`~/.life-is-short/whatsapp/config.json` (or `$LIS_WHATSAPP_HOME/config.json`, or `--config <file>`). Everything but `server` and `token` has a default.

| Field | Default | What it does |
|---|---|---|
| `server` | | Your app's address, e.g. `https://life-is-short.example.com`. |
| `token` | made by `init` | The collector's key (`wa_…`). `"env:NAME"` reads it from that environment variable instead; `LIS_WHATSAPP_TOKEN` works too. |
| `source.type` | `bridge` | `bridge` reads the bridge's database; `ndjson` reads [lines on stdin](#other-bridges-ndjson). |
| `source.messagesDb`, `source.contactsDb` | found by `init` | The bridge's `messages.db`, and `whatsapp.db` for names (next to it by default). |
| `timeZone` | this computer's | Where "tomorrow" is read. |
| `dateOrder` | `DMY` | `MDY` reads 12/01 as 1 December. |
| `backfillDays` | `7` | How far back the first sync goes (0 to 365). |
| `retentionDays` | `60` | How long the server keeps it (7 to 365); older is deleted at the next sync. |
| `everySeconds`, `heartbeatMinutes` | `15`, `5` | How often it looks for new messages, and sends an empty batch when there's nothing new. |
| `levels.names` | `true` | Send chats' and group senders' names. Off, Claude says "someone on WhatsApp". |
| `levels.signals` | `true` | Send L2. Off, only L1 goes: no waiting, promises or automations to speak of. |
| `levels.excerpts` | `[]` | Chats that may send excerpts (L3): names, WhatsApp ids or phone numbers in any format. |
| `chats.skip` | `[]` | Chats never sent at all, the same way. |
| `chats.only` | `[]` | If set, only these chats are sent. |
| `chats.groups`, `chats.broadcasts`, `chats.channels` | `true`, `false`, `false` | Which kinds of chat are sent. |
| `automations.reply` | on | `afterHours` (4), `maxAgeHours` (48), `groups` (false), `any` (false), `priority` (`important`), `label`, `goal`. `null` turns it off. |
| `automations.promise` | on | `undated` (false), `maxAgeHours` (48), `priority`, `label`, `goal`. `null` turns it off. |
| `automations.maxOpen` | `8` | At most this many of their tasks open at once. `"automations": null` turns both off. |

`label` and `goal` are ids from your planner (a label's id from Settings → Labels; a goal's from `list_goals`), so the tasks land in that section or on that goal.

## Ask Claude

Once it's syncing, in any Claude conversation with Life is short connected:

- *"Plan my day."* The morning plan reads `whatsapp_rundown` along with your goals and calendar.
- *"Who's waiting on me on WhatsApp?"*
- *"What did I promise people this week? Make tasks for the ones with a date."*
- *"Anything on WhatsApp for tomorrow?"*
- *"What's going on in the Seed round group?"*

| Tool | What it does |
|---|---|
| `whatsapp_rundown` | One answer for the day: who's waiting on a reply (urgent and asking first, then longest), who you're waiting on, what you promised, what's coming up in the next week, the busiest chats, and how fresh it is (`stale` after 30 minutes without a sync). `days` widens the window. *Read-only.* |
| `whatsapp_chats` | Chats, most recent first, filtered by name, kind, or `waiting: you` / `them`. Paged. *Read-only.* |
| `whatsapp_chat` | One chat by id or name: its state and its messages' metadata, newest first, optionally only those with some signals. *Read-only.* |

None of them can send a message or change anything; Claude makes tasks from what they say with `create_task`, after asking. An item an automation already made a task for says so (`task`), so Claude doesn't make it twice.

## The automations

They run in the app each time a batch comes in, heartbeats too, and only touch tasks whose id starts with `wa-`.

**Reply to …** A one-to-one chat whose last word is theirs, for at least `afterHours`, about something that wants an answer (a question, an ask, a day, money, a call, urgency or a mention; `any: true` drops that) gets a task in your backlog: *Reply to Rahul Sharma*, 15 minutes, due on the day the message points to, Urgent if it said so. The notes say since when, how many messages and what they carry, with excerpts if the chat allows them. **When you reply on WhatsApp, the task ticks itself off.** Groups only count with `groups: true`, and only where you're mentioned. A wait that started more than `maxAgeHours` ago when it's first seen gets no task, so a first sync doesn't flood the planner.

**Promised …** A message of yours with a promise and a day (*I'll send it tomorrow*) in the last `maxAgeHours` gets a task due that day: *Promised Priya: I'll send it tomorrow* with an excerpt, *Do what you promised Priya* without. `undated: true` makes one for every promise. Tick it off yourself when it's done.

Either way: a task is made once per wait or promise. One you delete stays deleted, one you edit keeps your edits, and one you reopen after it ticked itself off stays open. At most `maxOpen` are open at once, urgent and oldest first. The planner shows them within seconds, like any task.

## Other bridges: NDJSON

With `"source": { "type": "ndjson" }`, the collector reads one JSON object per line on stdin, so any bridge that can print its messages (whatsapp-web.js, Baileys, WAHA, Evolution API) can feed it:

```sh
my-bridge --json | node scripts/whatsapp/collect.mjs run
```

```json
{"chat": "919876543210@s.whatsapp.net", "chat_name": "Rahul Sharma", "chat_kind": "dm", "id": "3EB0C767D26A1D2E", "at": "2026-11-28T10:42:00+05:30", "from_me": false, "sender": "919876543210", "sender_name": "Rahul", "type": "text", "text": "Can you send the deck by Friday?", "mentions_me": false}
```

`chat` and `id` are required, with `at` (RFC 3339, or epoch seconds or milliseconds); `chat_kind: "group"` marks a group when the id doesn't end in `@g.us`; `type` is `text`, `image`, `video`, `audio`, `voice`, `document`, `sticker`, `location`, `contact`, `poll` or `other`; `body` works for `text`. `mentions_me: true` gives the `mention` signal, which groups need for the reply automation. The words are dropped here, as with the bridge. Lines that aren't messages are counted and skipped.

## How it's locked down

- **The words stay on your computer.** Signals are worked out there; only L3 excerpts, from chats you list, ever leave it, and the server drops words from any other chat.
- **No phone numbers.** Chats, senders and messages are HMAC keys under a 32-byte secret in `~/.life-is-short/whatsapp/state.json`, which never leaves your computer. Names are sent as you see them; with `levels.names: false`, not at all.
- **Its own key, and only half of what's needed.** The collector's key (`wa_…`, 256 bits) lives in a config file only you can read; the database keeps its sha256 (`private.wa_keys`). The ingest functions also want `MCP_SERVER_KEY`, which only the app's server has: the collector's key alone, the server key alone, or the anon key gets nothing.
- **It can't read your planner.** The collector's key reads only what it sent and the tasks it made, and writes only tasks whose id starts with `wa-`, and only their status once made. Your other tasks, goals, settings and sign-in are out of its reach.
- **Claude reads, never writes.** The three tools are read-only, behind the same OAuth connection as the rest (`mcp_wa_*` want the server key and a live access token).
- **It keeps what it needs, for as long as you say.** `retentionDays` (60) on the server, then deleted; the tables are in the `private` schema, which the API can't reach, and they aren't in the realtime feed or the backup copy (they're rebuilt from the bridge if you need them).
- **The weekly check knows about it.** `scripts/backup/checks.mjs` allows exactly the six new signed-out functions (`wa_ingest`, `wa_state`, `wa_put` and `mcp_wa_*`, all needing the server key) and still blocks any other.

## Turn it off, or forget it all

- **Pause:** stop the collector. Claude's rundown says the data is stale after 30 minutes.
- **Change what's sent:** edit the config and restart; it applies from the next message. To resend with new settings, delete `state.json`'s `cursor` and run again (`backfillDays` back).
- **Revoke the key:** `init --force` makes a new one, then run its SQL; the old key stops working at once.
- **Forget everything** on the server (the key, chats, messages, and the list of tasks the automations made; the tasks themselves stay as ordinary tasks), in the SQL editor:

  ```sql
  select private.forget_whatsapp();
  ```

  And on your computer, delete `~/.life-is-short/whatsapp/`.

## When something's wrong

| It says | What to do |
|---|---|
| `Reading the bridge's database needs Node.js 22.13 or newer` | Update Node, or use the ndjson source. |
| `Couldn't find the bridge's messages.db` | Set `source.messagesDb` to `…/whatsapp-bridge/store/messages.db`. |
| `doesn't look like the WhatsApp bridge's messages.db` | It's another bridge's database: use the ndjson source. |
| `401: This key isn't the one the database knows` | Run the SQL from `collect.mjs key` in the SQL editor. |
| `503: Run supabase/migrations/0013_whatsapp.sql` | The migration hasn't run on the database the app uses. |
| `503: it needs Supabase and MCP_SERVER_KEY` | Set up [Connect Claude](setup.md#8-connect-claude-optional) first. |
| `couldn't send (… ); N kept for later` | The app or the network is down; it tries again by itself and sends what's kept. |
| Claude: *WhatsApp isn't connected* | No key yet: steps 2 and 3. |
| No "Reply to …" tasks | They wait `afterHours` (4) and need something that wants an answer; `check` shows the signals a message gets. |
