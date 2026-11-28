<p align="center"><img src=".github/assets/banner.svg" alt="Life is short — Do the one thing that matters right now." width="100%"></p>

<p align="center">
  <a href="https://github.com/abhinav-adtechs/life-is-short/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/abhinav-adtechs/life-is-short/ci.yml?branch=main&style=for-the-badge&label=CI&logo=githubactions&logoColor=white" alt="CI"></a>
  <a href="https://life-is-short-pi.vercel.app"><img src="https://img.shields.io/badge/website-life--is--short--pi.vercel.app-F2A541?style=for-the-badge&logo=vercel&logoColor=white" alt="Website"></a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4E98E8?style=for-the-badge" alt="MIT license"></a>
  <a href="https://github.com/abhinav-adtechs/life-is-short/commits/main"><img src="https://img.shields.io/github/last-commit/abhinav-adtechs/life-is-short?style=for-the-badge" alt="Last commit"></a>
  <a href="https://github.com/abhinav-adtechs/life-is-short/stargazers"><img src="https://img.shields.io/github/stars/abhinav-adtechs/life-is-short?style=for-the-badge" alt="GitHub stars"></a>
</p>

<p align="center"><b>Say what's on your mind. Life is short turns it into tasks, puts them on your calendar,<br>and shows you the one thing to do right now.</b></p>

<p align="center">
  <a href="#watch-it"><b>Watch it</b></a> ·
  <a href="#at-a-glance">At a glance</a> ·
  <a href="#claude-and-mcp-at-a-glance">Claude + MCP</a> ·
  <a href="#start-in-two-minutes">Start in two minutes</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#docs">Docs</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#contributing">Contributing</a>
</p>
[Goals](#goals-first) · [How it works](#how-it-works) · [Repeats](#things-that-come-back) · [Review](#see-how-it-went) · [Design](#designed-to-get-out-of-the-way) · [Make it yours](#make-it-yours) · [Sharing](#share-a-view-keep-the-keys) · [Claude](#connect-claude) · [Security](#locked-down-by-default) · [Run your own](#quick-start)

<br>

## Watch it

<a href="https://github.com/abhinav-adtechs/life-is-short/raw/main/docs/media/showcase.mp4"><img alt="Life is short in 25 seconds: the planner with today's outcomes, a spoken-style dump turned into a plan, Done on the next task, ticking off a step on a goal's map, the three themes and the phone" src="docs/media/showcase.gif" width="100%"></a>

<p align="center"><b><a href="https://github.com/abhinav-adtechs/life-is-short/raw/main/docs/media/showcase.mp4">▶ Watch the full walkthrough</a></b> (1 min 40 s, 1080p): goals, dumping, the map, the review, themes, the phone, Claude over MCP, security and running your own.<br><sub>Everything on screen is made-up demo data. The recording is reproducible: <a href="scripts/showcase"><code>scripts/showcase</code></a>.</sub></p>

## At a glance

| | What you get |
|---|---|
| 🎯 **Goals first** | Four or five goals, each with what **done** means as key results, and sub-goals under them, OKR style. Every task moves a goal or is **off-goal**. Each goal is a **route** (what's up next, what's ready, what you're waiting on) and a **map** with the critical path to the finish. Done goals go to an **archive**. [More ↓](#goals-first) |
| 🌅 **Plan the day with Claude** | Each morning Claude picks the few goals today is for and the **outcome** each one produces. **Today's outcomes** sit across the top of the calendar, ticked off as you go. [More ↓](#goals-first) |
| ☀️ **Today, on its own** | What the planner opens on: today and nothing else. What's done and how much of your day is still free, **only the goals today moves**, and the whole day as a **timeline** with now on it, the one thing to do when nothing's on, and what you missed. Done is one tap, and it feels like it; so is Delete. [More ↓](#goals-first) |
| 🎙️ **Dump · Slot · Do** | Type it or say it. The AI pulls out every task, spots what's already on your list, and shows you the plan before anything changes. A day or a time goes on the calendar; the rest waits, ranked. The screen shows **the one thing to do now**. [More ↓](#how-it-works) |
| 🔁 **Things that come back** | *"Every Monday and Thursday"*, *"4 times a week"*, *"20 times, then stop"*: one at a time, on its day. [More ↓](#things-that-come-back) |
| 📊 **See how it went** | A score out of 100 for a day, week or month: done and missed, time on each goal, rhythm, flow and load. [More ↓](#see-how-it-went) |
| 📆 **One calendar** | Calendar events and Google Tasks from up to five Google accounts, read-only, slotted around. [More ↓](#your-whole-life-one-calendar) |
| 📱 **Every screen** | Live sync between phone and laptop, and **iPhone, iPad and Mac apps** with on-device dictation, Siri, Shortcuts and **widgets**. [More ↓](#on-every-screen-you-own) |
| 👀 **Share a view** | A view-only window for someone else, signed in with an emailed code. They suggest; you approve. [More ↓](#share-a-view-keep-the-keys) |
| 🤖 **Claude, over MCP** | A built-in **MCP server** at `/mcp` with OAuth 2.1: **16 tools** to read and change goals, tasks and the day, and read WhatsApp. [More ↓](#claude-and-mcp-at-a-glance) |
| 💬 **WhatsApp, as metadata** | A collector on your computer reads your WhatsApp bridge, keeps who, when and what each message carries (a question, an ask, a promise, a date), and drops the words. Claude sees who's waiting on you; **"Reply to …"** tasks tick themselves off when you reply. [More ↓](#whatsapp-as-metadata) |
| 🔐 **Locked down** | PIN + authenticator code, Face ID or a passkey; row-level security; a strict CSP; a nightly, breach-checked backup. [More ↓](#locked-down-by-default) |
| 🪶 **No keys needed** | No AI key? A built-in parser. No database? It runs **entirely in your browser**. [More ↓](#quick-start) |

### Claude and MCP at a glance

Add `https://<your-domain>/mcp` as a custom connector in Claude (claude.ai, the desktop app or Claude Code), sign in to your planner as you always do, and press **Allow**.

| | Tools |
|---|---|
| **Goals** | `list_goals` · `get_goal` (its chart as Mermaid) · `change_goals` (up to 40 changes to goals and charts at once) · `delete_goal` |
| **Tasks** | `list_tasks` · `get_task` · `create_task` · `update_task` · `complete_task` · `reopen_task` · `delete_task` |
| **The day** | `get_today` · `plan_today` |
| **WhatsApp** | `whatsapp_rundown` · `whatsapp_chats` · `whatsapp_chat` (read-only, [docs/whatsapp.md](docs/whatsapp.md)) |

Then just ask: *"Plan my day around my goals."* · *"What's blocking the podcast? Draw me its chart."* · *"Make a goal to run a half marathon by February, with 20 training runs before the race."* Claude says what it's about to change before it changes a goal's shape, and asks before deleting anything. Every tool, and how the connection is secured: [Connect Claude ↓](#connect-claude).

### Start in two minutes

```sh
git clone https://github.com/abhinav-adtechs/life-is-short.git
cd life-is-short && npm install
npm run dev        # open http://localhost:3000/app
```

No keys needed: it runs in your browser with a built-in parser. Add Supabase for sync and sign-in, a free Gemini key for the AI, and Google for your calendars when you want them: the [setup guide](docs/setup.md) and the [go-live checklist](docs/go-live.md) take you to your phone, step by step.

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.png">
  <img alt="Life is short on a laptop and a phone: the Next task, today's outcomes planned with Claude, each goal's card with its progress and next tasks, and the calendar" src="docs/images/hero-light.png">
</picture>

<br>

## Why Life is short?

**Stop managing your to-do list.**

You get about four thousand weeks. That's it. And most to-do apps want you to spend them _organising_: projects, tags, inboxes, contexts, reviews, a list that only gets longer.

**Life is short does the opposite.** One box to dump things into. One answer on the screen.

> **Dump it.** Type it or say it. A word, a list or a thirty-second ramble. You see the plan before anything changes.
>
> **Slot it.** A day or a time puts it on your calendar. Anything else lands in a backlog, already prioritised.
>
> **Do it.** The screen shows the one thing to do now, a **Done** button and a **Schedule** button. Nothing else to manage.

No folders. No filing: the AI even picks the goal. No "weekly review". You don't keep a system going; you get on with your day.

<br>

## Goals first

A list of tasks says what's busy. It doesn't say what matters. So Life is short starts from **four or five goals**: the outcomes you're working towards right now, like an objective with its key results.

On a laptop the planner has **three views**, a switch at the top:

- **Today.** What the planner opens on, every time: today on its own, without the noise: no backlog, no other days, no other goals, and each task shown once. Across the top, the date, how many of today's tasks are done (everything on the page, with a slot or without), how much of your day is still **free**, and the day as a strip from its start to its end with now marked. On the left, **only the goals today moves**: once the day is planned, **today's outcomes**, each with its outcome, today's steps as a bar and where it'll be **by tonight** (*tasks 2 → 4 of 6 by tonight*); until then, the goals with work on the calendar today, with **Plan with Claude** above them. Under them, what's today's with **no slot yet** (overdue, due today, in today's plan, or a calendar's all-day event), with **Slot it today**. On the right, the day as a **timeline**: every task, calendar event and repeat with a time today, in order down one line, each with how long it runs, the goal it moves, and whether it's done, missed, blocked, on now or next (*in 1 h 20 min*); what you ticked off without a time sits at the moment you did it, and the **free time** still to come shows between them. **Now** is on the line and is the biggest thing on the page: what's on as a card with how long is left and **Done**, or, when nothing's on, how long you're free and the one thing to do, with **Done** and **Start now**. A task you missed that's back in the backlog stays on the line, once, at the last slot it missed (*missed 2 slots today*): tick it off if you did it, or **Slot it later today**. The line opens on now. **Done is one tap** on a task's circle, or **D** for the one on now: the circle fills in its goal's colour and bursts, the row lights up, the day's count jumps and the goal's bar fills, with Undo in case. **Delete is one tap too**: the bin at the end of a task's line (on a laptop it shows when you point at the row), or beside **Done** on the card for now, with Undo on the toast; one of a repeat's is skipped and the repeat goes on. Tick off the last one and the top says *Everything's done for today*. On a phone it's the **Today** tab, one column: the goals, then the timeline, then what has no slot.
- **Calendar.** The task you're on, then **your goals** down the left, one card each: how much of its work is done, big (*20% · 1 done · 4 to go*), its deadline, key results and time this week, and its **next tasks** in the order to do them (tick them off, or drag one onto the calendar; **more** shows the rest). Once today is planned, the goals in today's focus come first and each says where it'll be **by tonight** (*Finish today's 2 and it's 60% by tonight*); the rest wait under **Not today**. Until then the rail says **Today isn't planned**, and so does a bar across the top of the calendar, with **Plan with Claude** (a new Claude conversation, the ask filled in) and **Copy the ask**. The **backlog** (every task not on the calendar, by goal) sits behind a tray at the foot. The calendar shows three days, today first, with **today's outcomes** across its top once the day is planned.
- **Goals.** Every goal on the left, most important first (**Archived** is a tab: goals you've marked done or dropped). Open one and its sub-goals show under it; the right-hand side shows it in full: what done means, with its sub-goals under the key results they serve, and its **Route**, or its **Map**, which opens in that same pane so the list stays there to jump to another goal (**Full screen** when you want the room). **Backlog** opens beside the list: drag a task onto the goal to put it on that goal. Done, Edit, Drop, Delete and reordering are all there.

- **Specific enough to finish.** "Launch the podcast", not "Podcast". Each goal says what **done** means (*Live on Spotify and Apple*, *100 subscribers*), lines you tick as they come true, and, if you like, a date to get it done by.
- **In a section.** Goals sit in the parts of your life you name: your company, a side project, Personal, Helping others. A task on a goal takes its section and its colour.
- **Ranked.** Your top goal first. The order breaks ties in the backlog.
- **Broken down, OKR style.** A goal can have **sub-goals**, and they can have their own, a few levels down. A sub-goal can serve the goal as a whole or one of its **key results**, and key results can have key results under them. Type them as an indented outline (Tab indents a line under the one above), or add them in place with **+ Key result** and **+ Sub-goal**. A key result is done once everything under it is, and each goal shows how far along it is, counting its key results and the sub-goals that serve them. The main page keeps one card per top goal: a sub-goal's tasks sit in its top goal's card, in its section, and its time counts towards it. Closing a goal closes what's under it; bringing a sub-goal back brings back the goals above it. **Delete** on any goal or sub-goal (in Goals, or **Delete for good** on a sub-goal on its parent's map) removes it for good with everything under it, after saying what goes: its open tasks stay in your planner off-goal, or go too if you choose, and done tasks stay. The panel offers Undo right there.
- **Change goals and their charts by saying so.** The chat bar takes more than tasks: *"book the studio before recording, and the podcast is done when it has 100 subscribers"* adds the task, draws the arrow and adds the key result, all in one plan you approve. The plan lists the chart changes under **Goals and charts**, with a box to leave them out.
- **Every task moves a goal, or it's off-goal.** The AI puts each thing you dump on the goal it moves, strictly: loosely related doesn't count. Errands, admin and favours land **off-goal**, which is fine, as long as you know. Change it on any task, drag it to another goal's row, or type a `#tag` naming the goal.
- **Time on goals, all week.** Tick something off, or sit through a meeting that's on a goal, and the time counts towards it. The header says what share of your week went to goals; **Goals** shows each one's time, what's planned, what's open and what's ticked; the review breaks it down by day, week or month and says which goal got nothing.
- **Plan the day with Claude, then do it.** Each morning, agree with Claude which few goals today is for and, for each, the **outcome** the day produces in plain words (*"Guests booked and episode 1 recorded"*). Claude saves it with `plan_today` and the day is **planned**: **Today's outcomes** sit across the top of the calendar, one card per goal in its colour, each with today's steps (tick them off right there), how many are done, and where the goal will be **by tonight**, counted in tasks and key results, never time (*tasks 1 → 4 of 5 by tonight*). The goal cards on the left say **Today**. Until it's planned the calendar has nothing on top, just a quiet *Today isn't planned*. **Clear** un-plans it; Claude can re-plan at any point in the day. The app picks up a plan Claude makes when its window comes to the front, or within two minutes.
- **Done, and into the archive.** Press **Done** on a goal's card on the main page (or in Goals, on its map, or on its route on a phone) and it's archived at once, with Undo; its open tasks go off-goal and the time you spent on it stays in your reviews. **Archive** (beside Edit goals, at the foot of Goals, and in the phone's ••• menu) lists every goal you've marked done or dropped, a month at a time, with how long it took, its key results and the time and tasks it took. Open its map to look back over it, **Bring back** one that isn't done after all (the sub-goals that closed with it come back too), or delete it for good.

**Urgent and Important still count**, with goals telling you *what matters* and priority telling you *when*. The main page is **a card per goal**, most important first. Each card leads with **how much of its work is done**, big (*30% · 3 done, 7 to go*), then its deadline, key results and time this week. **What's blocked is called out** with what's holding it up (*2 blocked, held up by waiting on "Guests confirm a date"*), one click from its route. Then its tasks, **on the calendar or not**, in the order to do them: what can start now before what's blocked, then urgent first, nearest deadline, soonest on the calendar. It shows five, then **View more**; **Route** drops down the goal's whole route, and **Map** opens every step on one map. A task on the calendar is **in its own colour** with its time, and a missed one comes back to its goal's card an hour after its slot. An **Off-goal** card comes last. Each task wears its priority as a pill (click it to change it: **Urgent → Important → Later**), and a row of chips shows one priority across every goal. Drag a task onto another goal's card to move it there, or onto a priority chip to change its priority. At the same priority, work on a goal comes before off-goal work, then deadlines, then your goals' order, so the **Next task** is whatever moves your goals soonest. It says which goal it moves.

### Every goal as a route to the finish

Each goal can be seen two ways: as a **route**, read top to bottom, and as a **map** of every step. Both are always current, and both say the same thing about what to do next.

**The route, right on the main page.** Press **Route** on a goal's card and the card drops down to show:

- **Up next**, big: the first step you can start on the critical path (inside a sub-goal if that's where it is), with **Done** and a time for it, and what it opens up (*Then "Edit episode 1" opens up*).
- **Also ready**: everything else you can do now, in its sub-goals too, the one on the calendar first.
- **Waiting on**: what's out of your hands, how long it's been (*1 day*) and what it holds up.
- **The route to the finish**: the steps still locked (*After "Record episode 1"*) and the key results still to reach, in the order they come, on one line.
- **Sub-goals**, each with its own ring, opening to its own route in place; and **Done**, folded away.

The card remembers being open in this browser, and a task on it drags like any task: onto another goal's card, a priority or the calendar. On a phone, opening a goal shows its route first, under a ring of how far along it is, with the map a tap away.

**The map.** Press **Map** (or "Moves ‹goal›" on the Next task) and the goal fills the screen as a route to a finish line:

- **The goal is the finish**, on the right: a ring that fills as its work gets done, with its date and the days left. Steps run left to right, each one column after the steps it needs, and every step nothing comes after leads on to the goal. Arrows that skip columns get a lane of their own, so they never run behind a step.
- **Past, present and future look different.** Done steps sit back, ticked in the goal's colour, and the route you've walked fills in with it. The one to do now wears **Up next** and a soft glow. Locked steps wait in grey with a lock and *After 2 steps*. The **critical path** still to go (the chain with the most work left) marches towards the goal.
- **Each kind of step has its own shape.** A step is a card with a ring to tick. **Waiting on** is a sand-coloured capsule with an hourglass and how long it's been. A **key result** is a flag pointing to the finish. A **sub-goal** opens in place as a frame with its own ring and its own steps; the toggle in its header closes it to a stack of cards with *4 inside* (each sub-goal remembers being closed in this browser). Double-click it for its own map, with a trail back up.
- **Ticking something off pays you back**: the check bursts, the arrows out of it fill in, what it held up lifts with its lock gone and takes the glow, the ring counts up, and a toast says what just opened, with Undo.
- **Hover a step** and the steps before and after it light up; the rest step back.
- **Floating controls, a full-screen canvas.** Where you are and how far along, top left; undo, history and the rest, top right; a minimap and zoom, bottom left (drag to pan, pinch or ⌘-scroll to zoom; zoomed out, titles grow so they stay readable). A **dock** at the bottom has everything you can add, in the shapes they have on the map, the backlog, and a bar to change the plan in your words.
- **Drag and drop that shows you before you let go.**
  - **Drag from the dock**: a **Step**, **Waiting on**, **Sub-goal** or **Key result**. Over an arrow, it goes **in between** and everything after it slides along to make room; over a step, it comes **after** it (or **before** it, or **alongside** it, depending on where you hold it); over a key result, it **leads to** it; anywhere else, it goes there. A click adds it next to the selected step instead.
  - **Bring in the backlog**: the dock's **Backlog** lists your off-goal tasks. Drag one onto the map the same way, or press its **+** to add it after the selected step.
  - **Move a step to another place in the route**: drag it onto a step to put it after, before or alongside it, onto an arrow to put it in between, or onto a sub-goal to put it into that sub-goal. What it leaves is joined back up, so that route stays whole, and the map shows where it'll land before you let go. Drag a step out of a sub-goal onto the goal's own route (or into another sub-goal's frame) to move it there.
  - **Move a step by hand** onto an empty spot: it lifts, lines up with the steps around it on guides, and settles where you put it (on a phone, hold it first). **Tidy up**, in the menu, lays the map out again.
  - **A selected step has its own toolbar**: **Link to…** joins it to a step that comes after it (click that step), and **Move to…** puts it on any goal or sub-goal, or off-goal. The side panel's **Goal** does the same.
  - **Draw an arrow** by dragging from a step's dot: it snaps to the step you reach, says *Then: ‹step›*, and turns red with the reason if it would make a loop. Let go on an empty spot and a new step goes there, after it. Or click the dot and then the step.
  - **A + on every arrow** puts a step in between.
- **Say what to change.** The bar in the dock takes it in words, typed or spoken (the mic, or **⌘K**; **/** jumps to it): *"after recording, send the guest the cut; editing waits on their OK"*. The changes are **shown on the map in green first**, with what they'll do in words; **Make the changes** (or Enter) makes them, Esc lets them go, and one Undo takes them all back. An empty goal offers to **draft a plan** for you.
- **Keys**: **Tab** adds the next step and **Enter** one alongside, and you type the title straight away. **Space** ticks the selected step off. Arrow keys move to the nearest step that way. **Delete** removes the selected arrow, or asks before deleting the selected step. **⇧1** fits the whole route, **⌘Z** undoes.
- The **side panel** edits a step: its title, length and priority, a time for it, what it needs first and what it unlocks, something to wait on, and making it repeat. **Repeating tasks** are one step for the whole series, with the repeat icon and how many are done.
- **History.** Every step added, linked, finished, renamed or resolved is logged, so you can see how the plan changed. Download it, or the map itself as **JSON** or as a **Mermaid** flowchart for GitHub, Notion or any docs tool. Claude reads each goal's chart (`list_goals`, `get_goal`) and builds them too (`change_goals`).

The arrows and waiting steps are kept on the goal in your synced settings; the history under `goal-log`. Nothing new to migrate.

## Features

<table>
<tr>
<td width="50%" valign="top">

### 🎙️ Dump it

Type or talk (`⌘K`). The AI pulls out every task with a title, priority, length and date, spots what's **already on your list**, and shows you the plan before anything lands. [How it works ↓](#how-it-works)

</td>
<td width="50%" valign="top">

### 🗓️ Slot it

A day or time goes on the calendar; a deadline waits in the backlog with a due date; anything else is ranked **Urgent**, **Important**, **Later**. One tap finds the next free gap on a 15-minute grid.

</td>
</tr>
<tr>
<td valign="top">

### ✅ Do it

The top of the screen is always the **Next task**, with **Done** and **Schedule**. Missed one? It stays an hour, then goes back on top of the backlog. No guilt, no lost tasks.

</td>
<td valign="top">

### 🔁 Things that come back

_"Order groceries every Monday and Thursday."_ Say it once and it repeats, one at a time, on its day and not before. [Repeats ↓](#things-that-come-back)

</td>
</tr>
<tr>
<td valign="top">

### 📊 See how it went

A score out of 100 for a day, week or month, worked out from every task: done and missed, time by label, rhythm, flow and load. [Review ↓](#see-how-it-went)

</td>
<td valign="top">

### 🎨 Make it yours

Three themes (**Tide**, **Night train**, **Day train**), ambient light, 10 accents, 9 fonts including Lexend and Atkinson Hyperlegible, increased contrast and reduced motion. [Themes ↓](#make-it-yours)

</td>
</tr>
<tr>
<td valign="top">

### 📆 One calendar for your whole life

Up to **five Google accounts**: Calendar events and Google Tasks on one calendar, each in its own colour. Read-only, nothing written back. [Google ↓](#your-whole-life-one-calendar)

</td>
<td valign="top">

### 📱 On every screen you own

Live sync between phone and laptop in seconds, plus **iPhone, iPad and Mac apps** with on-device dictation, Siri and Shortcuts. [Apps ↓](#on-every-screen-you-own)

</td>
</tr>
<tr>
<td valign="top">

### 👀 Share a view, keep the keys

A view-only window into your planner: you pick what they see and until when; they sign in with a code sent to their email. [Sharing ↓](#share-a-view-keep-the-keys)

</td>
<td valign="top">

### 🤖 Connect Claude

A built-in **MCP server** at `/mcp` with OAuth 2.1, so Claude can read and change your tasks as a custom connector. [Claude ↓](#connect-claude)

</td>
</tr>
<tr>
<td valign="top">

### 🔐 Locked down by default

PIN + authenticator code, PIN + Face ID, or a passkey. Row-level security in the database, a strict CSP, and a nightly breach-checked backup. [Security ↓](#locked-down-by-default)

</td>
<td valign="top">

### 🪶 Works with no keys at all

No AI key? A built-in parser understands "tomorrow at 9", "by Friday", "urgent", "2h" and "someday". No Supabase? It runs **entirely in your browser**.

</td>
</tr>
</table>

## How it works

<p align="center">
  <img alt="Typing a rambling note into the chat bar: the AI ticks off booking the guests, puts a call on tomorrow at 9, gives the passport a deadline and puts a new mic on the podcast goal, and nothing changes until Apply" src="docs/images/dump.gif" width="100%">
</p>

<table>
<tr>
<td width="33%" valign="top">

### 1 · Dump

Type in the chat bar or tap the mic (or press `⌘K`, `Ctrl K` on Windows) and **just talk**. Your words stream in as you speak, and it keeps listening until you tap stop or press `⌘K` again; `Esc` throws it away with an Undo.

_"Finished the roadmap draft. Call the plumber tomorrow at 9, landing page copy is due Friday, and book a haircut at some point."_

The AI reads it like a good assistant would. It pulls out every task, gives each a short title, a priority and a realistic length, and works out dates. It also spots when you're talking about something **already on your list**: "finished the roadmap" ticks it off instead of adding a duplicate.

**Nothing lands until you say so.** When you stop talking you get the full transcript and the plan, one row per change: _add_, _move_, _tick off_. On a laptop the plan shows on the calendar too, dashed, right where it would go. Tap a change to edit it, untick one you don't want, or just keep talking ("make the haircut Thursday afternoon") and the plan updates. **Apply** and it's done, with Undo; the chat clears for next time and lands in your history.

</td>
<td width="33%" valign="top">

### 2 · Slot

- **Said a day or a time?** It goes straight onto the calendar.
- **Said a deadline?** It waits in the backlog with a due date.
- **Said neither?** It waits in the backlog, ranked: **Urgent**, **Important**, **Later**, then by due date.
- **Every task gets a goal or goes off-goal**, and a section, like your company, **Personal** or **Helping others**. The AI picks both from what you said, or type a `#tag`.

When you're ready, one tap finds the **next free gap in your day**, on a 15-minute grid, inside the hours you set.

</td>
<td width="33%" valign="top">

### 3 · Do

The top of the screen is always the **Next task**: the task on your calendar at this minute, or the most important thing in your backlog, with how long you have for it.

**Done.** Or **Schedule**: click a time, or take the next free slot. Below it you see what comes **Next**.

Slipped past something? When its slot ends without a tick, it stays on your calendar for an hour, in case you did it and just haven't ticked it off. Then it goes **back on top of your backlog**, ready for another go. No guilt, no lost tasks.

</td>
</tr>
</table>

**It learns how you talk.** The AI knows you spoke, so it reads past misheard words, fillers and "at 3, no, 4" and shows what it took you to mean (what the mic heard is a tap away). Mic got a word wrong? **Fix what I said** and it asks again. Every chat you apply teaches it: your names and places, what the mic mishears ("plum bar" is _plumber_), and how you put things ("kal" means tomorrow). The mic listens out for your words from then on, and a mishearing it's sure of is fixed while you're still talking. Pick the mic's language (English (India), say) and see or change everything it learned in **Settings → Voice**.

Every capture, move and tick comes with **Undo**. A half-typed thought is still there when you come back. No AI key? A built-in parser understands "tomorrow at 9", "by Friday", "urgent", "2h" and "someday", so it keeps working.

## A closer look

### Things that come back

_"Order groceries every Monday and Thursday."_ _"Gym Mon, Wed and Fri at 7am."_ _"Pay rent on the 1st of every month."_ _"Run every Mon, Wed and Fri, 20 times."_ _"Check support tickets 4 times a week."_

Say it once and it's a **repeat**: every day, on weekdays, on the days you name (several times a week), every other week (bi-weekly), every few days or once a month. The AI hears it, and so does the built-in parser. Or open any task and pick **Repeat**.

- **On its day, not before.** Each day it lands on, you get one ordinary task. With a time it goes on the calendar; without one it waits in the backlog, due that day. Thursday's grocery order is never Tuesday's Next task.
- **One at a time.** Skip Monday's order and Thursday's takes its place, so you never have two "Order groceries". The one you skipped still counts as missed in the review.
- **Ahead on the calendar.** Repeats with a time show faintly on the days to come, and slotting works around them.
- **Change the task, change the repeat.** Rename it, re-prioritise it or put it on a goal, and the ones to come follow. Moving one on the calendar moves just that one.
- **A number of times a week.** *"4 times a week"* (or *"twice a month"*), on any day or only some: one at a time waits in your backlog, due Sunday. Tick it and the next comes the next day, until that many are done; then nothing till Monday. Each row shows this week's count (*2/4 wk*, highlighted when there aren't enough days left), and the editor keeps the log: this week against the target, and each week before it. Pick **Times a week** in the editor, or just say it.
- **It can end.** On a day (*until 31 March*), or once it's been done a number of times (*20 runs*): ticked ones count, missed ones don't. Set it under **Ends** in the editor, or just say it.
- **On a goal, as one step.** A repeat on a goal is a single step on its map, with the repeat icon and how many are done (*8/20*), so a goal like a half marathon can be "run 20 times, then race". What comes after it waits until it's over. On the goal's card, the runs still to come count towards what's left to do.
- **Skip one or stop them all.** Delete today's to skip it; it won't come back. Pick *Doesn't repeat*, say *"stop the grocery repeat"*, or use **Settings → Repeats**, which lists everything that repeats and when it comes next.

### See how it went

Open **Analytics** (at the top on a laptop, in the `•••` menu on a phone) for how the week is going, then **Full review** for how a **day, week or month** went, worked out from everything on your list. Step back through earlier ones with the arrows (or ← and →).

- **A score out of 100**, and what it's made of: how much of what came due got done, how much on its day, how many of your busy days you got something done, and how your Urgent and Important work fared. Under it, what stood out, in plain sentences.
- **Done and missed.** Every task with a slot or a deadline is on time, late, missed or still to come. A missed task goes back to your backlog, but its slot still counts as missed where it happened, and so does one you reslot or delete, so the review stays honest.
- **Goals.** Time on each goal and off-goal, your tasks and your Google meetings together, with each one's share, what got done and what was missed. It says what share of your time went to goals, against the stretch before.
- **Type of work.** The same by section.
- **Day by day, hour by hour.** Stacked by section, with missed slots marked. Pick a day to open it. Every chart has a table view.
- **Rhythm, flow and load.** The hour you get the most done, what came in against what went out, how long things take from capture to done, how full your calendar was against your day, and quick wins against deep work.
- **The trend and the tasks behind it.** The last 14 days, 8 weeks or 6 months side by side, and every task that was missed, late, done or still to come.

A week still under way is held up against last week up to the same point, so a Tuesday isn't measured against a whole week.

### Designed to get out of the way

There are only two heavy things on any screen: **the task you're on, and the mic.** Everything else stays quiet.

Pick a light to plan by. **Tide** is cool and bright: a slow wave runs under the current time, and a hairline across the Next task fills as your day goes. **Night train** is warm amber on deep blue, with the light of a passing platform sweeping across now and then and a lamp glowing by the task you're on. **Day train** is the same carriage by daylight. Prefer stillness? Turn the ambient light down to Quiet or Still.

<p align="center">
  <img alt="Three phone screens: the Next task above the goal cards, today's outcomes above the day's timeline, and Night train" src="docs/images/phone.png" width="100%">
</p>

**On your phone** it's focused: it opens on today on its own, with your goal cards (the Next task on top with Done and Schedule) or your calendar a tab away, and the chat bar under your thumb. Tap Schedule, then tap a time; the timeline marks the next free slot for you. Press and hold a task to drag it onto **Done** or the **trash**. How the day and week are going, how much went to goals, Goals, Analytics, Share and Settings are in the `•••` menu.

**On your laptop** it opens up into a full planner: the Next task and your goal cards on the left, a calendar that fits your day on the right, and the chat bar floating over it.

- **Your goals are your backlog:** a card per goal and one for off-goal, each with its progress, deadline, time this week and next few tasks, **+ Task** to add one in place, **Route** to drop down its route and **Map** to plan it out. The **All · Urgent · Important · Later** chips show one priority across every goal. Drag a task onto another card to change its goal, or onto a chip to change its priority.
- **One divider, sized your way.** Drag it and the calendar shows 1, 2, 3, 5 or 7 days, settling on the nearest. Arrow keys step it, a double-click resets it. Give the goals the room and their cards sit side by side.
- **The calendar fits your day:** your hours fill the height, with one tap for anything earlier or later, and a live wave (or line) at the current time.
- **Drag** a task from its goal's card onto any time. Drag it back to unschedule it.
- **Drop it on Done or the trash.** While you drag a task, two targets rise where the chat bar sits: **Done** ticks it off, the **trash** deletes it. Both come with Undo.
- **Drag the edge** of a block to make it longer or shorter.
- **Click, then click.** Pick a task, then click a time slot, or take the next free one.
- **The chat bar** (`⌘K` to speak, `⇧⌘K` to type) grows into a panel: the plan comes back as a list of changes to tick on or off before you apply them, and History keeps every past chat with its Undo.
- **Analytics, Share and Settings** slide in from the side, so the planner stays in view.
- **Keyboard-friendly:** `E` edits, `Enter` opens a block, `Delete` sends it back to the backlog, `Esc` closes anything.

</details>

It feels fast because it is fast: rows rise in, ticked tasks get a check-and-strike, the next task's time flips in, and your theme loads before the first frame, so it never flashes. Reduced motion keeps all of it still.

### Make it yours

<p align="center">
  <img alt="The planner in the Tide, Night train and Day train themes" src="docs/images/themes.png" width="100%">
</p>

- **3 themes:** Tide, Night train and Day train, or match your device (Night train after dark, Tide by day).
- **Ambient light:** Present, Quiet or Still. Reduced motion holds it still too.
- **10 accent colours**, each theme's own, or pick your own. Life is short adjusts it until it's readable on your background.
- **9 fonts**, including **Lexend** and **Atkinson Hyperlegible** for easier reading.
- Text size, list density, **increased contrast**, reduced motion, and a 12- or 24-hour clock.
- **Your day:** set the hours you work. The calendar shows them, auto-slotting stays inside them, and the AI plans around them.
- **Your sections:** the parts of your life your goals live in, named, coloured and ordered your way. Every task wears its section's colour, so work time and personal time read at a glance.
- Week starts Monday, Sunday or Saturday. Shade weekends, show ISO week numbers, colour events by section, account, calendar or priority.

<p align="center">
  <img alt="Settings → Appearance in a side panel over the planner: theme cards, accent colours and ambient light" src="docs/images/settings.png" width="100%">
</p>

Every change previews live and **follows you to your other devices**. The theme, accent and ambient light stay per device, so your phone can follow the sun while your laptop rides the night train.

### Your whole life, one calendar

Connect **up to five Google accounts**, personal and work alike. Their **Google Calendar events and Google Tasks** land on the same calendar, each account in its own colour, so Life is short slots your tasks around the meetings you already have.

- It refreshes every 30 minutes while the app is open.
- A meeting that's on two of your accounts shows **once**.
- You choose which calendars to pull, per account. Holidays and other subscriptions stay off until you tick them.
- Give each account a **section** (or one calendar inside it, like a gym calendar on your work account) and its events take that section's colour. Put a meeting on a goal and its time counts towards it.
- It's **read-only**: nothing is written back to Google. Your priorities, notes and done ticks stay yours.

### On every screen you own

Add a task on your phone in the queue for coffee and it's **on your laptop within seconds**. Live sync keeps every open screen up to date, and the phone and the laptop each get a layout built for them.

**Apps for iPhone, iPad and Mac** wrap the same planner in a native window: dictation on the device, Siri and Shortcuts ("Dump a thought in Life is short"), Home Screen quick actions, and a Mac menu bar with every shortcut. They update whenever the planner does, and ship through TestFlight. See [`docs/apple.md`](docs/apple.md).

**Widgets** put the one thing to do now on your Home Screen and lock screen, with how long you have for it and what comes next. Pick **the window**, the view out of the train for the time of day (amber at dawn and dusk, the meadow by day, balloons at the weekend, night after eight) with your task on a ticket, or **your theme**. The large one adds today's outcomes and the rest of your day like a departures board. They keep up with your day on their own between visits to the app. [Widgets ↓](docs/apple.md#widgets)

[![Apple apps](https://img.shields.io/github/actions/workflow/status/abhinav-adtechs/life-is-short/apple.yml?branch=main&style=flat-square&label=Apple%20apps&logo=apple&logoColor=white)](https://github.com/abhinav-adtechs/life-is-short/actions/workflows/apple.yml)

Want to try it without an account? Run it with no keys and it works **entirely in your browser**.

### Share a view, keep the keys

Let someone see your planner without handing it over. **Settings → Sharing**: add their email, pick what they see and for how long, and send them the link.

- **What they see is up to you:** the backlog, the calendar (today, upcoming or all), titles or just _busy_, with or without your Google events. Never your notes.
- **No account, no password:** they open the link and sign in with a code sent to that email. The link on its own isn't enough.
- **They can suggest, you decide:** a task for your backlog or a time on your calendar. A small badge tells you, and nothing lands until you approve it.
- **You always know your exposure:** who can see what, until when, which devices are signed in, and a log of every sign-in, view and wrong code. **See what they see** shows you exactly that, and **Stop sharing** signs them out on the spot.

### Connect Claude

Ask Claude about your day, or have it sort your list, and the changes land in the planner while you watch. Life is short has its own **MCP server** at `/mcp`, so Claude (claude.ai, the desktop app and Claude Code) can use it as a **custom connector**.

**In claude.ai:** Settings → Connectors → **Add custom connector**, and paste

```
https://<your-domain>/mcp
```

Claude sends you to your planner to sign in (the PIN and a code, Face ID or a passkey, exactly as on any day) and asks whether to allow it. Press **Allow** and you're back in Claude. Settings → **Claude** in the planner shows the same address with a Copy button, lists every connection and when it was last used, and disconnects one on the spot.

| tool | what it does |
|---|---|
| `list_goals` | Your goals, most important first, each followed by its sub-goals: its parent and the key result it serves, what done means (nested key results, with what's ticked), how far along it is, the date, the section, how many tasks are open and done on each, and its flow chart (steps, what each needs first, what's blocked, the critical path). *Read-only.* |
| `get_goal` | One goal in full: everything `list_goals` shows for it, its chart as a **Mermaid** flowchart Claude can draw for you, and what happened to the chart lately. With `depth` over 1, each sub-goal's step carries that sub-goal's own chart, that many levels down (the whole tree the canvas shows), and the Mermaid draws each sub-goal as a subgraph. *Read-only.* |
| `change_goals` | **Build or change goals and their flow charts**, with the chart builder's own operations, up to 40 in one call: goals, sub-goals for a key result, key results, steps (one-off or repeating), "waiting on" steps, arrows, edits, ticks, moves and removals. It covers everything about a goal: move an existing goal under another (or one of its key results) or back to the top, reorder goals, set a goal's section, move and nest key results, change how a repeating step repeats, move a step, waiting step or sub-goal to another goal, and drop or delete a goal (its open tasks go off-goal, or go with it if you say so). `edit_goal` moves a goal under a parent (or back to the top) and ranks it; `add_step` takes a due date. An arrow only joins steps on one goal and never moves a task. Says what changed, and lists under `skipped` anything it couldn't do and why, down to a field an operation doesn't take, so nothing is dropped silently; it returns the charts it touched. *Marked destructive*, since it can take steps off or delete them. |
| `list_tasks` | Open, done or all; by goal, project, due date, time on the calendar or words in the title and notes. Ranked like the backlog, paged with a cursor. *Read-only.* |
| `get_task` | One task with its notes, what you said when you added it, and its repeat. *Read-only.* |
| `create_task` | Title, description, due date, priority, goal, project, status, and a time on the calendar or not. With `repeat` it's a repeating task (every day, some weekdays, monthly, so many times a week, until a date or a number of times), on the calendar at a time of day or waiting in the backlog. |
| `update_task` | Any of those by id; only what you pass changes. `scheduled` reschedules it and `null` takes it off the calendar or clears a field. `repeat` makes a task repeat or changes how and when its series repeats; `repeat: null` stops it. A series' id (`rep:<id>`, which `get_task` shows) changes it when none of it is open. |
| `complete_task`, `reopen_task` | Tick it off, or open it again. |
| `delete_task` | Gone for good (one of a repeating task's: just that one). *Marked destructive*, so Claude asks first. |
| `get_today` | Whether the day is planned and, if so, each goal in focus with its outcome, its steps and how far along it is (tasks and key results), plus everything on the calendar that day. Where the morning's planning starts. *Read-only.* |
| `plan_today` | Marks the day as **planned**: the goals in focus (up to 5, most important first), each with the outcome the day produces and, optionally, the tasks that make it. Replaces the day's plan; an empty focus un-plans it. Schedules nothing. |
| `delete_goal` | A goal, with every sub-goal under it, gone for good. Its open tasks go off-goal, or with `with_tasks` go too (never Google's) and its repeating tasks stop; done tasks stay. *Marked destructive*, so Claude asks first. |
| `whatsapp_rundown` | If you've [connected WhatsApp](#whatsapp-as-metadata): who's waiting on a reply from you, who you're waiting on, what you promised, what's coming up this week and the busiest chats, as metadata and signals. *Read-only.* |
| `whatsapp_chats`, `whatsapp_chat` | Your chats, filtered by name, kind or who's waiting on whom; and one chat's messages as metadata, newest first. *Read-only.* |

Every tool has a JSON schema for its input and output and answers with compact JSON: ids, titles, status, priority, goal, project, due date, scheduled time and when it last changed, in your time zone. A **project** is a section (Work, Personal…); a task on a goal takes the goal's. A change to a repeating task carries on to the ones to come, a missed slot Claude moves still counts in your review, and Google items stay Google's: Claude can tick them off or re-prioritise them, not rename, move or delete them.

**Plan through Claude.** Ask it in your own words, and it builds the chart with `change_goals`, the same operations as the bar on every chart:

- *"Make a goal to launch the podcast by 15 December: done when it's live on Spotify and Apple and has 100 subscribers. Steps: write the outline, book three guests, wait on them to confirm a date, then record episode 1."*
- *"On the podcast, add 'Grow to 100 subscribers' as a sub-goal for '100 subscribers', with cutting a trailer as its first step."*
- *"What's blocking the podcast? Draw me its chart."* (`get_goal`'s Mermaid, drawn in the conversation)
- *"I booked the guests: tick it off, and push the release notes to after the beta call."*
- *"Move 'Order a new mic' under the podcast, for 'first 3 episodes recorded', and make the half marathon my top goal."*
- *"Put 'feed submitted' under 'live on Spotify and Apple', and delete the old launch goal with its open tasks."*

Claude says what it's about to change before it changes a goal's shape, and asks before deleting. Every change goes in the chart's history, and the planner shows it the next time its window comes to the front. To undo one, ask Claude to put it back or change it on the chart.

**Locked down like the rest.** It's OAuth 2.1 as the [MCP authorization spec](https://modelcontextprotocol.io/specification) asks (discovery, dynamic client registration, PKCE, tokens bound to `/mcp`), with your own sign-in as the consent screen. The database holds only hashes of the tokens, and its connector functions answer only this app's server. An access token lasts an hour, a refresh token 30 days and is replaced each time it's used, and a token that turns up twice ends the connection. Claude never sees your Google account, chat history, shares or anything about signing in. More in [`docs/security.md`](docs/security.md#connecting-claude).

<details>
<summary><b>Run it</b>: the migration, the server key and the two variables</summary>

<br>

It's part of the app, so it runs wherever the app runs. It needs Supabase (tasks kept only in a browser can't be reached from a server) and a server key:

1. Run `supabase/migrations/0009_connectors.sql`, then `0010_goals.sql`, `0011_connector_goals.sql` and `0012_day_plans.sql`, in the Supabase SQL editor (on the backup too).
2. Make a key, and give the database its sha256:

   ```sh
   openssl rand -base64 33                      # this is MCP_SERVER_KEY
   printf %s '<the key>' | shasum -a 256       # then: select private.set_mcp_key_hash('<the 64 hex characters>');
   ```

3. Set `MCP_SERVER_KEY` (and in production `APP_URL=https://<your-domain>`) where the app runs, then `npm run dev` or `npm run build && npm start`. `/mcp` answers `401` with a pointer to its sign-in until a client has a token. Setup details are in [`docs/setup.md`](docs/setup.md#8-connect-claude-optional).

</details>

<details>
<summary><b>Put it online</b>: Vercel, Fly.io, Railway, Render or a Cloudflare Tunnel</summary>

<br>

Claude connects from Anthropic's servers, so `/mcp` has to be reachable over **HTTPS** at a public address. The URL to paste is always `https://<that address>/mcp`.

- **Vercel** (how the app is set up to run): add `MCP_SERVER_KEY` and `APP_URL` to the project's environment variables and redeploy. Done.
- **Fly.io, Railway or Render:** deploy it as a Node app: build with `npm ci && npm run build`, start with `npm start` (it listens on `$PORT`), and set `MCP_SERVER_KEY`, `APP_URL` and the Supabase variables. Each gives you an HTTPS address, or put your own domain on it. The two `NEXT_PUBLIC_` values are baked in when it's built:
  - **Railway, Render:** a new web service from this repo with those build and start commands; set every variable before the first build.
  - **Fly.io:** `fly launch` writes a Dockerfile for the app. Set the server's secrets with `fly secrets set MCP_SERVER_KEY=… APP_URL=https://<app>.fly.dev`, declare `ARG NEXT_PUBLIC_SUPABASE_URL` and `ARG NEXT_PUBLIC_SUPABASE_ANON_KEY` before the build step in that Dockerfile, and deploy with `fly deploy --build-arg NEXT_PUBLIC_SUPABASE_URL=… --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=…`.
- **A Cloudflare Tunnel** to a copy on your own machine: `npm run build && npm start`, then

  ```sh
  cloudflared tunnel --url http://localhost:3000
  ```

  prints an `https://<random>.trycloudflare.com` address to try it with; set `APP_URL` to it and restart. For an address that stays put, make a named tunnel to your own domain (`cloudflared tunnel create`, then route a hostname to `http://localhost:3000`).

Whichever you pick, the redirect back to Claude is limited to `claude.ai` and `claude.com` (and `localhost` for testing). Another client, say a self-hosted one, needs its host in `MCP_REDIRECT_HOSTS`.

</details>

<details>
<summary><b>Try it with the MCP Inspector</b></summary>

<br>

```sh
npx @modelcontextprotocol/inspector --cli https://<your-domain>/mcp --transport http --method tools/list
```

It registers itself, opens your browser to sign in and allow it, and lists the tools; `--method tools/call --tool-name list_tasks` calls one. Leave out `--cli` for the web UI.

</details>

### WhatsApp, as metadata

Your WhatsApp knows who's waiting on you and what you promised; the planner can too, without keeping your messages. Run a WhatsApp bridge such as [whatsapp-mcp](https://github.com/lharries/whatsapp-mcp) on your computer, and the collector beside it (`scripts/whatsapp/collect.mjs`, no npm packages) reads its database, read-only, and sends your own Life is short three levels, the first two by default:

- **L1, metadata:** which chat (as a key, never a phone number), its name, when, which way, what kind, how long.
- **L2, signals,** worked out on your computer from the words, which then go no further: a question, an ask, a promise, a day (and which day: *kal bhej dunga* on a Saturday is Sunday), money, a link, urgency, a call, an *ok*. English and Hinglish.
- **L3, excerpts:** only from chats you list, the first 280 characters of a message that carries a signal.

Then ask Claude *"Who's waiting on me on WhatsApp?"*, or just *"Plan my day"*: `whatsapp_rundown` says who's waiting on a reply (urgent first), who you're waiting on, what you promised and what's coming up. Two automations put tasks in your planner: **Reply to Rahul** once someone has waited four hours about something that wants an answer, ticked off by itself when you reply, and **Promised Priya: I'll send it tomorrow**, due tomorrow. Made once each; one you delete stays deleted.

```sh
node scripts/whatsapp/collect.mjs init --server https://<your-domain> --bridge ~/whatsapp-mcp
node scripts/whatsapp/collect.mjs check       # what it finds, and one message exactly as it would be sent
node scripts/whatsapp/collect.mjs run
```

The collector has its own key, which with the server's key writes only WhatsApp metadata and its own `wa-` tasks, and reads none of your others. Everything is kept 60 days, then deleted; `select private.forget_whatsapp();` deletes it all. Setup, every config field, the NDJSON format for other bridges and how it's locked down: [`docs/whatsapp.md`](docs/whatsapp.md).

### Locked down by default

Your task list is a map of your life, so it's protected like one.

- **PIN + authenticator code** to get in, once a day; or **PIN + Face ID** on your iPhone and iPad; or a **passkey** (Face ID, Touch ID, Windows Hello) on its own. After your first sign-in it never asks for your password again. There's no sign-up page and no email links to phish. People you share with never get an account: they get a view-only window, decided by the database.
- **The database checks it, not only the app.** Row-level security refuses to return a single task unless this session passed both checks, or a passkey, in the last 24 hours. Face ID after your PIN can only renew a device you've already signed in on with a code. Your authenticator app always stays, so there's always a second step. A stolen password, PIN or session token on its own reads nothing.
- **Five wrong PINs** and the PIN is wiped and every session is signed out.
- **A strict Content-Security-Policy**, HSTS, no framing and no caching of API responses.
- **A nightly backup** to a second database in another region. Before each copy it runs a set of breach checks, and if anything looks off it refuses to overwrite your last good copy. A weekly check confirms the two copies match exactly.

The full write-up is in [`docs/security.md`](docs/security.md).

## Tech stack

**App** &nbsp;
![Next.js](https://img.shields.io/badge/Next.js_16-App_Router-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![CSS](https://img.shields.io/badge/plain_CSS-custom_properties-663399?style=flat-square&logo=css&logoColor=white)

**Data and hosting** &nbsp;
![Supabase](https://img.shields.io/badge/Supabase-Auth_·_Realtime_·_RLS-3FCF8E?style=flat-square&logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)

**AI and integrations** &nbsp;
![Gemini](https://img.shields.io/badge/Google_Gemini-8E75B2?style=flat-square&logo=googlegemini&logoColor=white)
![Google Calendar](https://img.shields.io/badge/Google_Calendar_&_Tasks-4285F4?style=flat-square&logo=googlecalendar&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-TypeScript_SDK-D97757?style=flat-square&logo=anthropic&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?style=flat-square&logo=zod&logoColor=white)

**Apple apps** &nbsp;
![Swift](https://img.shields.io/badge/Swift-F05138?style=flat-square&logo=swift&logoColor=white)
![UIKit and AppKit](https://img.shields.io/badge/UIKit_·_AppKit-WKWebView-000000?style=flat-square&logo=apple&logoColor=white)
![XcodeGen](https://img.shields.io/badge/XcodeGen-147EFB?style=flat-square&logo=xcode&logoColor=white)

**Quality** &nbsp;
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![PGlite](https://img.shields.io/badge/PGlite-SQL_tests-336791?style=flat-square&logo=postgresql&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)

## Architecture

One Next.js app serves the public home page, the planner, its API routes and the MCP server. The planner's logic lives in pure, tested modules under `lib/`; where tasks are kept is a swappable `TaskRepo` (your browser, or Supabase with realtime sync). The iPhone, iPad and Mac apps are native shells around the same `/app` page.

```mermaid
flowchart LR
    subgraph Clients
        B["Browser: phone or laptop"]
        N["iPhone, iPad and Mac apps<br/>(apple/: WKWebView shells)"]
        C["Claude: claude.ai, desktop, Claude Code"]
        V["Share viewer (no account)"]
    end

    subgraph App["Next.js app on Vercel"]
        P["proxy.ts<br/>CSP nonce per request"]
        UI["Planner at /app<br/>components/ + lib/"]
        S["Sort route<br/>api/sort"]
        G["Google routes<br/>api/google/*"]
        SH["Sharing routes<br/>api/share/* + shared page"]
        M["MCP server + OAuth 2.1<br/>mcp, oauth/*"]
    end

    subgraph Supabase["Supabase (primary)"]
        A["Auth: password, TOTP, passkeys"]
        DB[("Postgres: tasks, settings<br/>RLS + private schema")]
        RT["Realtime"]
    end

    B --> P --> UI
    N --> P
    V --> SH
    C --> M
    UI -->|"TaskRepo (lib/repo)"| DB
    UI --> A
    RT -->|"changes from other devices"| UI
    DB --> RT
    UI --> S --> GEM["Gemini, JSON schema<br/>(on failure: lib/parse.ts in the client)"]
    UI --> G --> GA["Google Calendar and Tasks<br/>(read-only)"]
    SH -->|"SHARE_SERVER_KEY"| DB
    SH --> MAIL["Gmail SMTP or Resend<br/>(sign-in codes)"]
    M -->|"MCP_SERVER_KEY + access token"| DB

    GH["GitHub Actions<br/>backup-sync / backup-verify"] -->|"breach checks, then copy"| BK[("Backup database<br/>another region")]
    DB -.->|"read-only backup_reader"| GH
```

The deep dive (modules, data flow of a dump, the data model, every key file) is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Quick start

> [!NOTE]
> Life is short is built to run as **your own private copy**: one person, your own database, nobody else's app.

**Prerequisites:** Node.js 20 or newer (CI runs 22) and npm. Everything else is optional.

```sh
git clone https://github.com/abhinav-adtechs/life-is-short.git
cd life-is-short
npm install
cp .env.example .env.local      # optional: fill in what you have
npm run dev                     # http://localhost:3000 is the home page; the planner is at /app
```

Without Supabase keys the planner runs in **local-only mode**, with tasks stored in your browser. Without a Gemini key, dumps are sorted by the keyword parser and the plan says so. That's enough to try it.

For your phone and laptop, add Supabase (sync and sign-in), a free Gemini key (AI sorting) and, if you like, Google:

- [**Setup guide**](docs/setup.md): local development, Supabase, Gemini, Google, Vercel and the full settings reference.
- [**Go-live checklist**](docs/go-live.md): every step from zero to running on your phone, in order.
- [**Security and backups**](docs/security.md): how sign-in, the database rules and the backup work.
- [**iPhone, iPad and Mac apps**](docs/apple.md): the design, the one-time Apple setup, and releasing to TestFlight.

| Script                                     | What it does                                                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `npm run dev`                              | Next.js dev server on <http://localhost:3000>                                                              |
| `npm test` | Vitest: the `lib/` logic, the backup checks and the SQL tests on PGlite, with the clock pinned to `Asia/Kolkata` |
| `npm run typecheck`                        | `tsc --noEmit`                                                                                             |
| `npm run build` / `npm start`              | Production build (also type-checks) and server                                                             |
| `node scripts/seed-sql.mjs <tasks.json> <email> > ~/seed.sql` | Turns your tasks file into SQL for the Supabase SQL editor (also `npm run seed-sql`). Keep the output outside the repo. |

> [!TIP]
> Turn on the repo's pre-commit hook once per clone: `git config core.hooksPath .githooks`. It refuses key, secret and task files, and staged content that looks like an API key or a private key.

## Configuration

Copy `.env.example` to `.env.local` (gitignored). Every variable is optional for local development; the table says what each one unlocks.

| Variable                                   | Needed for                 | What it does                                                                                                     |
| ------------------------------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                 | Sync and sign-in           | Supabase project URL. Empty = local-only mode. Baked in at build time.                                           |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`            | Sync and sign-in           | Supabase `anon` key (public by design; row-level security protects the data). Baked in at build time.            |
| `GEMINI_API_KEY`                           | AI sorting                 | Server only. Without it, dumps go through the keyword parser.                                                    |
| `GEMINI_MODEL`                             | Optional                   | Comma-separated models to try in order. Default `gemini-3.1-flash-lite,gemini-flash-lite-latest`.                |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google pull                | OAuth client (type "Web application"). The secret also derives the key that seals stored refresh tokens.         |
| `GOOGLE_SITE_VERIFICATION`                 | Optional                   | Search Console's HTML-tag token, only while proving you own the site for Google's OAuth review.                  |
| `ALLOW_LOCAL_MODE`                         | Optional                   | `1` allows running without Supabase in production (a private preview, say). Leave unset on Vercel.               |
| `SHARE_SERVER_KEY`                         | Sharing                    | Long random value (`openssl rand -base64 33`); the database keeps only its sha256.                               |
| `SHARE_SMTP_USER`, `SHARE_SMTP_PASS`       | Sharing email (Gmail)      | A Gmail address and an app password. Used whenever both are set.                                                 |
| `SHARE_SMTP_HOST`, `SHARE_SMTP_PORT`       | Optional                   | Another mail server instead of Gmail (465 TLS, 587 STARTTLS).                                                    |
| `RESEND_API_KEY`, `SHARE_EMAIL_FROM`       | Sharing email (Resend)     | Resend on a domain you verified there; `SHARE_EMAIL_FROM` like `Life is short <share@yourdomain.com>`.           |
| `MCP_SERVER_KEY`                           | Connecting Claude          | Long random value; the database keeps only its sha256 (`private.set_mcp_key_hash`).                              |
| `APP_URL`                                  | Connecting Claude          | The site's public address, e.g. `https://lifeisshort.example.com`. Keeps the OAuth issuer stable behind proxies. |
| `MCP_REDIRECT_HOSTS`                       | Optional                   | Extra OAuth redirect hosts, comma-separated. `claude.ai`, `claude.com` and loopback are always allowed.          |
| `APPLE_TEAM_ID`, `LIS_BUNDLE_ID`           | Passkeys in the Apple apps | Serve `/.well-known/apple-app-site-association` so the apps can use the site's passkeys.                         |

Never commit real values. In production they live in Vercel's environment variables; the two `NEXT_PUBLIC_` values need a redeploy to change.

<details>
<summary><b>GitHub Actions secrets and variables</b> (backup and Apple release)</summary>

<br>

| Name                                                           | Kind             | Used by                                                                                             |
| -------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------- |
| `PRIMARY_DB_URL`, `BACKUP_DB_URL`                              | secret           | `backup-sync.yml`, `backup-verify.yml`: Session pooler URLs for `backup_reader` and `backup_writer` |
| `OWNER_EMAIL`                                                  | secret           | Backup breach checks: your sign-in email                                                            |
| `SUPABASE_CA_CERT`                                             | secret, optional | Only if Supabase replaces the CA bundled in `scripts/backup/supabase-ca-2021.crt`                   |
| `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`                    | secret           | `apple-release.yml`: an App Store Connect Admin API key                                             |
| `APPLE_TEAM_ID`, `LIS_SERVER`, `LIS_BUNDLE_ID`, `LIS_PASSKEYS` | variable         | `apple-release.yml`: team, the server the apps open, bundle id, passkeys on/off                     |

Setup for each is in [`docs/security.md`](docs/security.md#set-up-the-backup) and [`docs/apple.md`](docs/apple.md#one-time-setup).

</details>

## Project structure

```text
life-is-short/
├── app/                      Next.js App Router
│   ├── page.tsx, home.css    public home page at /
│   ├── app/                  the planner at /app
│   ├── privacy/, shared/     privacy policy, and the share viewer's page
│   ├── api/sort/             Gemini sorting (falls back to the keyword parser)
│   ├── api/google/           OAuth and the read-only Calendar/Tasks pull
│   ├── api/share/            the share viewer's sign-in, view and suggestions
│   ├── api/whatsapp/ingest/  where the WhatsApp collector sends its batches
│   ├── mcp/, oauth/          the MCP server and its OAuth 2.1 endpoints
│   └── .well-known/          OAuth discovery and apple-app-site-association
├── components/               React UI: Planner, Phone, Laptop, Matrix, Calendar, Chat, Review, Settings…
├── lib/                      pure, tested logic (parse, place, capture, plan, repeat, review, layout…)
│   ├── repo/                 TaskRepo: localStorage and Supabase adapters
│   ├── mcp/                  what each MCP tool does
│   └── server/               server-only code: auth, Google, sharing, MCP OAuth
├── supabase/
│   ├── migrations/           0001–0013: schema, 2FA rule, PIN, sharing, labels, passkeys, Face ID, connectors, goals, day plans, WhatsApp
│   └── roles/                backup_reader (primary) and backup_writer (backup) logins
├── scripts/
│   ├── backup/               nightly sync, weekly verify, breach checks, restore
│   ├── db/                   PGlite harness and SQL tests for sharing, connectors and WhatsApp
│   ├── whatsapp/             the WhatsApp collector: reads your bridge, sends metadata and signals
│   ├── brand/, scenes/       logo and painted scenes (Python)
│   ├── showcase/             the demo video and README images, recorded from made-up data
│   └── seed-sql.mjs          tasks.json → seed SQL
├── apple/                    iPhone, iPad and Mac apps (XcodeGen project, Swift core package)
├── docs/                     setup, go-live, security, apple, architecture, images, media (the video)
├── proxy.ts                  per-request CSP nonce
├── next.config.ts            security headers, no-store on API/MCP/OAuth
└── .githooks/pre-commit      blocks secrets and task files
```

## Docs

| Guide                                                | What's in it                                                                                                                              |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [`docs/setup.md`](docs/setup.md)                     | Local development, Supabase, seeding tasks, Gemini, Google, sharing, Vercel, passkeys, connecting Claude, and the full settings reference |
| [`docs/go-live.md`](docs/go-live.md)                 | The ordered runbook from zero to running on your phone, plus checks after go-live                                                         |
| [`docs/security.md`](docs/security.md)               | Sign-in, passkeys, Face ID, sharing, connecting Claude, the backup database and restoring from it                                         |
| [`docs/whatsapp.md`](docs/whatsapp.md)               | WhatsApp as metadata: the collector, the three levels, the config, Claude's tools, the automations and the NDJSON format                  |
| [`docs/apple.md`](docs/apple.md)                     | The native apps: design, bridge, one-time Apple setup, Xcode, TestFlight, App Store review                                                |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)       | Modules, data flow, data model and key files                                                                                              |
| [`apple/README.md`](apple/README.md)                 | Building the apps from the `apple/` folder                                                                                                |
| [`scripts/brand/README.md`](scripts/brand/README.md) | How the logo, icons and link previews are drawn                                                                                           |
| [`scripts/showcase/README.md`](scripts/showcase/README.md) | How the showcase video and the README's images are recorded from made-up demo data                                                  |

## Roadmap

- [ ] Set `metadataBase` so link previews point at the deployed site, not `localhost`
- [ ] Make the migration lists agree across `setup.md`, `go-live.md` and `security.md`
- [ ] Export your tasks to a file that **Import** reads back
- [ ] Component tests for the planner UI
- [ ] An automated accessibility check for the home page, privacy page and planner

Ideas and bugs live in [Issues](https://github.com/abhinav-adtechs/life-is-short/issues).

## Contributing

Contributions are welcome. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the dev setup, the checks CI runs, commit conventions and the PR checklist. Please follow the [Code of Conduct](https://github.com/abhinav-adtechs/.github/blob/main/CODE_OF_CONDUCT.md), and report security issues privately as described in the [security policy](https://github.com/abhinav-adtechs/.github/blob/main/SECURITY.md).

## License

[MIT](LICENSE) © 2026 Abhinav Das

## Star history

<a href="https://star-history.com/#abhinav-adtechs/life-is-short&Date"><img src="https://api.star-history.com/svg?repos=abhinav-adtechs/life-is-short&type=Date" alt="Star history chart" width="600"></a>

<br>

<div align="center">

### Life is short.

**Dump it. Slot it. Do it.**

Built by [Abhinav Das](https://github.com/abhinav-adtechs)

If this project helped you, consider giving it a ⭐

</div>
