#!/usr/bin/env node
// The WhatsApp collector for Life is short (docs/whatsapp.md). Run it on the computer where your WhatsApp bridge runs:
//
//   node scripts/whatsapp/collect.mjs init --server https://<your app>   make a key and a config, print the SQL to run
//   node scripts/whatsapp/collect.mjs check                              what it finds and what it would send
//   node scripts/whatsapp/collect.mjs run [--once] [--dry-run]           send new messages' metadata as they come
//   node scripts/whatsapp/collect.mjs key                                print the SQL for the current key again
//
// It reads the bridge's database read-only, works out L1 (metadata) and L2 (signals) here, drops the words, and posts
// batches to <server>/api/whatsapp/ingest. Nothing leaves this computer that `check` and `run --dry-run` don't show
// you first. No npm packages: Node.js 22.13 or newer for the bridge's database, 20 for the ndjson source.

import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { BATCH_MESSAGES, DEFAULTS, VERSION, batchesOf, fromNdjson, readConfig, shape } from './core.mjs';
import { expand, findMessagesDb, openBridge } from './bridge.mjs';

const DAY = 864e5;

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const [k, v] = a.slice(2).split('=', 2);
    const name = k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (v !== undefined) out[name] = v;
    else if (['server', 'bridge', 'home', 'config'].includes(name)) out[name] = argv[++i];
    else out[name] = true;
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const HOME = expand(args.home || process.env.LIS_WHATSAPP_HOME || join(homedir(), '.life-is-short', 'whatsapp'));
const FILES = {
  config: expand(args.config || join(HOME, 'config.json')),
  state: join(HOME, 'state.json'),
  outbox: join(HOME, 'outbox.jsonl'),
};

const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = (...a) => console.error(`[${stamp()}]`, ...a);
const sha = s => createHash('sha256').update(s, 'utf8').digest('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const die = msg => { console.error(msg); process.exit(1); };

/** Write a file only you can read, all at once. */
function writePrivate(path, text) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, text, { mode: 0o600 });
  renameSync(tmp, path);
}

function loadConfig() {
  if (!existsSync(FILES.config)) die(`No config at ${FILES.config}. Start with: node scripts/whatsapp/collect.mjs init --server https://<your app>`);
  let raw;
  try { raw = JSON.parse(readFileSync(FILES.config, 'utf8')); } catch (e) { die(`${FILES.config} isn't valid JSON: ${e.message}`); }
  return readConfig(raw);
}

/** This computer's secret (the keys chats and people become) and how far it has read. */
function loadState() {
  let s = {};
  try { s = JSON.parse(readFileSync(FILES.state, 'utf8')); } catch { /* first run */ }
  if (typeof s.secret !== 'string' || s.secret.length < 64) {
    s = { secret: randomBytes(32).toString('hex'), cursor: {}, created: Date.now() };
    writePrivate(FILES.state, JSON.stringify(s, null, 2) + '\n');
  }
  s.cursor ??= {};
  return s;
}
const saveState = s => writePrivate(FILES.state, JSON.stringify(s, null, 2) + '\n');

const sqlFor = token => `select private.set_whatsapp_key_hash('${sha(token)}');`;

/* ---------- init ---------- */

function init() {
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  const token = 'wa_' + randomBytes(32).toString('base64url');
  if (existsSync(FILES.config)) {
    if (!args.force) {
      const cfg = loadConfig();
      console.log(`Already set up: ${FILES.config}\n(--force makes a new key and keeps the rest of the config.)\n`);
      if (cfg.token) console.log(`The SQL for its key, if you haven't run it yet:\n\n  ${sqlFor(cfg.token)}\n`);
      return;
    }
    // A new key, everything else as you left it. The old key stops working once the database has the new one's hash.
    let raw;
    try { raw = JSON.parse(readFileSync(FILES.config, 'utf8')); } catch (e) { die(`${FILES.config} isn't valid JSON: ${e.message}`); }
    writePrivate(FILES.config, JSON.stringify({ ...raw, token }, null, 2) + '\n');
    console.log(`Made a new key in ${FILES.config}. Run this in the Supabase SQL editor; the old key stops working then:\n\n  ${sqlFor(token)}\n`);
    return;
  }
  const db = findMessagesDb(args.bridge);
  const config = {
    ...structuredClone(DEFAULTS),
    server: String(args.server || '').replace(/\/+$/, ''),
    token,
    source: { type: args.ndjson ? 'ndjson' : 'bridge', messagesDb: db || (args.bridge ? expand(args.bridge) : ''), contactsDb: '' },
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  };
  writePrivate(FILES.config, JSON.stringify(config, null, 2) + '\n');
  loadState();
  console.log(`Made a key and a config: ${FILES.config} (only you can read it).
${db ? `Found the bridge's database: ${db}` : config.source.type === 'bridge' ? 'Didn’t find the bridge’s messages.db: set source.messagesDb in the config.' : 'Source: NDJSON on stdin.'}

1. In Supabase → SQL editor, on the database your app uses, run:

   ${sqlFor(token)}

   (It needs supabase/migrations/0013_whatsapp.sql there first. The database keeps only this sha256.)
${config.server ? '' : '\n   Then set "server" in the config to your app’s address, e.g. https://life-is-short.example.com\n'}
2. Look over the config: chats.skip (never sent), levels.excerpts (chats that may send short excerpts; none by
   default), automations (the "Reply to …" and "Promised …" tasks). docs/whatsapp.md has every field.

3. See what it finds and what it would send, then start it:

   node scripts/whatsapp/collect.mjs check
   node scripts/whatsapp/collect.mjs run --dry-run --once
   node scripts/whatsapp/collect.mjs run
`);
}

/* ---------- sending ---------- */

async function post(cfg, batch) {
  try {
    const res = await fetch(`${cfg.server}/api/whatsapp/ingest`, {
      method: 'POST',
      headers: { authorization: `Bearer ${cfg.token}`, 'content-type': 'application/json', 'user-agent': `life-is-short-whatsapp/${VERSION}` },
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(30000),
    });
    const body = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, status: res.status, body } : { ok: false, status: res.status, message: body.message || res.statusText };
  } catch (e) {
    return { ok: false, status: 0, message: e?.cause?.message || e?.message || String(e) };
  }
}

const readOutbox = () => {
  if (!existsSync(FILES.outbox)) return [];
  return readFileSync(FILES.outbox, 'utf8').split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
};
const appendOutbox = recs => appendFileSync(FILES.outbox, recs.map(r => JSON.stringify(r)).join('\n') + '\n', { mode: 0o600 });
const writeOutbox = recs => writePrivate(FILES.outbox, recs.length ? recs.map(r => JSON.stringify(r)).join('\n') + '\n' : '');

const tasksLine = t => [t?.made?.length ? `made ${t.made.length} task(s)` : '', t?.closed?.length ? `ticked off ${t.closed.length}` : ''].filter(Boolean).join(', ');

/** Send what's waiting in the outbox, oldest first; stop at the first failure and keep the rest for next time. */
async function flush(cfg) {
  let pending = readOutbox(), sent = 0, size = BATCH_MESSAGES, tasks = { made: [], closed: [] };
  while (pending.length) {
    const part = pending.slice(0, size);
    const [batch] = batchesOf(part, cfg, size);
    const r = await post(cfg, batch);
    if (r.status === 413 && size > 25) { size = Math.floor(size / 2); continue; }
    if (!r.ok) return { ok: false, sent, ...r };
    pending = pending.slice(part.length);
    writeOutbox(pending);
    sent += part.length;
    tasks = { made: [...tasks.made, ...(r.body.tasks?.made ?? [])], closed: [...tasks.closed, ...(r.body.tasks?.closed ?? [])] };
    log(`sent ${part.length} message(s) from ${batch.chats.length} chat(s): ${r.body.stored ?? 0} stored, ${r.body.skipped ?? 0} skipped${tasksLine(r.body.tasks) ? `; ${tasksLine(r.body.tasks)}` : ''}${pending.length ? `; ${pending.length} to go` : ''}`);
  }
  return { ok: true, sent, tasks };
}

/** An empty batch: says the collector is alive, and lets the automations look again as time passes. */
async function heartbeat(cfg) {
  const r = await post(cfg, batchesOf([], cfg)[0]);
  if (r.ok && tasksLine(r.body.tasks)) log(`automations: ${tasksLine(r.body.tasks)}`);
  return r;
}

/* ---------- sources ---------- */

async function bridgeSource(cfg) {
  const b = await openBridge(cfg.source);
  return {
    name: `the bridge's database (${b.path})`,
    bridge: b,
    pull(state) {
      let cur = state.cursor.bridge;
      const { last } = b.stats();
      // A new database, or the same one recreated: start again, with the backfill.
      if (!cur || cur.path !== b.path || cur.rowid > last) cur = { path: b.path, rowid: 0, backfilling: true };
      const since = Date.now() - (cur.backfilling ? cfg.backfillDays : cfg.retentionDays) * DAY;
      const records = [];
      let done = false, read = 0;
      for (let i = 0; i < 20; i++) {
        const page = b.read(cur.rowid, 1000);
        for (const m of page.messages) { const r = shape(m, cfg, state.secret, { since }); if (r) records.push(r); }
        read += page.messages.length;
        cur.rowid = page.last;
        if (page.messages.length < 1000) { done = true; break; }
      }
      if (done && cur.backfilling) { cur.backfilling = false; if (read) log('caught up with the bridge'); }
      state.cursor.bridge = cur;
      return { records, done, read };
    },
    close: () => b.close(),
  };
}

function ndjsonSource(cfg) {
  const queue = [];
  let ended = false, bad = 0;
  const rl = createInterface({ input: process.stdin });
  rl.on('line', l => { if (!l.trim()) return; const m = fromNdjson(l); if (m) queue.push(m); else bad++; });
  rl.on('close', () => { ended = true; });
  return {
    name: 'NDJSON on stdin',
    pull(state) {
      const since = Date.now() - cfg.retentionDays * DAY;
      const got = queue.splice(0);
      if (bad) { log(`skipped ${bad} line(s) that aren't messages (docs/whatsapp.md has the format)`); bad = 0; }
      return { records: got.map(m => shape(m, cfg, state.secret, { since })).filter(Boolean), done: ended && !queue.length, read: got.length };
    },
    close: () => rl.close(),
  };
}

/* ---------- check ---------- */

async function check() {
  const cfg = loadConfig();
  const state = loadState();
  const on = v => (v ? 'on' : 'off');
  console.log(`Config: ${FILES.config}
  server        ${cfg.server || '(not set)'}
  key           ${cfg.token ? `set (sha256 ${sha(cfg.token).slice(0, 12)}…)` : '(not set)'}
  time zone     ${cfg.timeZone}, dates ${cfg.dateOrder}
  levels        names ${on(cfg.levels.names)}, signals ${on(cfg.levels.signals)}, excerpts from ${cfg.levels.excerpts.length} chat(s)
  chats         groups ${on(cfg.chats.groups)}, broadcasts ${on(cfg.chats.broadcasts)}, channels ${on(cfg.chats.channels)}; skip ${cfg.chats.skip.length}${cfg.chats.only.length ? `, only ${cfg.chats.only.length}` : ''}
  automations   ${cfg.automations?.reply ? `reply after ${cfg.automations.reply.afterHours} h` : 'reply off'}, ${cfg.automations?.promise ? `promises${cfg.automations.promise.undated ? ' (all)' : ' with a day'}` : 'promises off'}, at most ${cfg.automations?.maxOpen ?? 0} open
  keeps         ${cfg.retentionDays} days on the server; first sync goes back ${cfg.backfillDays} days`);
  if (cfg.source.type === 'bridge') {
    const src = await bridgeSource(cfg);
    const s = src.bridge.stats();
    console.log(`\nBridge: ${src.bridge.path}
  ${s.messages} message(s) in ${Object.values(s.chats).reduce((a, b) => a + b, 0)} chat(s) (${Object.entries(s.chats).map(([k, n]) => `${n} ${k}`).join(', ') || 'none'}), ${s.names} contact name(s)
  newest message: ${s.newest ? new Date(s.newest).toLocaleString() : 'none'}`);
    const page = src.bridge.read(Math.max(0, s.last - 500), 500);
    const since = Date.now() - Math.max(cfg.backfillDays, 1) * DAY;
    const shaped = page.messages.map(m => shape(m, cfg, state.secret, { since: 0 }));
    const recent = page.messages.filter(m => m.at >= since).length;
    const kept = shaped.filter(Boolean);
    console.log(`  of its last ${page.messages.length}: ${kept.length} would be sent, ${page.messages.length - kept.length} left out (status updates, skipped chats, kinds that are off); ${recent} in the last ${Math.max(cfg.backfillDays, 1)} day(s)`);
    const sample = kept.at(-1);
    if (sample) console.log(`\nThe newest one, exactly as it would be sent (no words unless its chat is listed for excerpts):\n${JSON.stringify(sample, null, 2)}`);
    src.close();
  } else {
    console.log('\nSource: NDJSON on stdin (docs/whatsapp.md has the format).');
  }
  if (args.offline) return;
  if (!cfg.server || !cfg.token) { console.log('\nSet server and token in the config to check the connection.'); return; }
  const r = await heartbeat(cfg);
  console.log(r.ok ? `\nServer: ${cfg.server} took the key. Ready: node scripts/whatsapp/collect.mjs run`
    : `\nServer: ${cfg.server} answered ${r.status || 'nothing'}: ${r.message}`);
  if (!r.ok) process.exitCode = 1;
}

/* ---------- run ---------- */

async function run() {
  const cfg = loadConfig();
  const dry = !!args.dryRun;
  if (!dry && (!cfg.server || !cfg.token)) die('Set server and token in the config first (or try --dry-run).');
  const state = loadState();
  const source = cfg.source.type === 'ndjson' ? ndjsonSource(cfg) : await bridgeSource(cfg);
  log(`collector ${VERSION}: reading ${source.name}${dry ? ', dry run: printing batches, sending nothing' : `, sending to ${cfg.server}`}`);
  let stop = false, wait = 0, nextTry = 0, lastPost = 0;
  const quit = () => { stop = true; };
  process.on('SIGINT', quit);
  process.on('SIGTERM', quit);
  while (!stop) {
    let records = [], done = false;
    try {
      ({ records, done } = source.pull(state));
    } catch (e) {
      // The bridge mid-write, or its database briefly locked: look again next time round.
      log(`couldn't read ${source.name}: ${e?.message || e}; trying again`);
      if (args.once) break;
    }
    if (dry) {
      for (const b of batchesOf(records, cfg)) if (b.messages.length) console.log(JSON.stringify(b));
    } else {
      if (records.length) appendOutbox(records);
      saveState(state);
      if (Date.now() >= nextTry) {
        const r = await flush(cfg);
        if (r.ok) {
          wait = 0;
          if (r.sent) lastPost = Date.now();
          if (Date.now() - lastPost >= cfg.heartbeatMinutes * 60000) {
            const h = await heartbeat(cfg);
            if (h.ok) lastPost = Date.now();
          }
        } else {
          // A key or config problem won't fix itself in seconds; a network one might.
          wait = [400, 401, 403].includes(r.status) ? 10 * 60000 : r.status === 503 ? 2 * 60000 : Math.min(5 * 60000, Math.max(15000, wait * 2));
          nextTry = Date.now() + wait;
          log(`couldn't send (${r.status || 'no answer'}: ${r.message}); ${readOutbox().length} kept for later, trying again in ${Math.round(wait / 1000)} s`);
        }
      }
    }
    if (args.once && done && (dry || !readOutbox().length || Date.now() < nextTry)) break;
    for (let t = 0; t < cfg.everySeconds * 10 && !stop; t++) await sleep(100);
  }
  if (!dry) saveState(state);
  source.close();
}

/* ---------- main ---------- */

const command = args._[0] || 'help';
const commands = {
  init, check, run,
  key: () => { const cfg = loadConfig(); console.log(cfg.token ? sqlFor(cfg.token) : 'No token in the config.'); },
  help: () => console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 12).map(l => l.replace(/^\/\/ ?/, '')).join('\n')),
};
if (!commands[command]) die(`Unknown command "${command}". Try: init, check, run, key.`);
Promise.resolve(commands[command]()).catch(e => die(e?.message || String(e)));
