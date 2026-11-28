// The WhatsApp collector: its signals and shaping (core.mjs), reading the bridge's database (bridge.mjs), and a whole
// run against a stand-in for the app (collect.mjs), checking that no words or phone numbers leave the computer.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  batchesOf, chatKey, chatKind, dueOf, fromNdjson, matches, nameOf, parseTime, readConfig, rulesOf, shape, signalsOf,
} from './core.mjs';
import { readBatch } from '../../lib/whatsapp.ts';

const run = promisify(execFile);
const SAT = Date.parse('2026-11-28T10:00:00+05:30');
const TZ = 'Asia/Kolkata';
const sig = (t, o = {}) => signalsOf(t, { at: SAT, tz: TZ, ...o });
const SECRET = 'f'.repeat(64);

describe('signals', () => {
  it.each([
    ['Can you send the deck by Friday?', ['ask', 'question', 'time'], '2026-12-04'],
    ['I’ll send it tomorrow', ['commitment', 'time'], '2026-11-29'],
    ['kal bhej dunga', ['commitment', 'time'], '2026-11-29'],
    ['Rs 500 bhej do', ['ask', 'money'], null],
    ['Pls transfer ₹5,000 today', ['ask', 'money', 'time'], '2026-11-28'],
    ['urgent!! call me', ['ask', 'meeting', 'urgent'], null],
    ['meeting at 5pm on 12/12', ['meeting', 'time'], '2026-12-12'],
    ['tum aa rahe ho kya', ['question'], null],
    ['Join https://meet.google.com/abc-defg-hij', ['ask', 'link', 'meeting'], null],
    ['Good morning!', ['greeting'], null],
    ['ok 👍', ['thanks'], null],
    ['Thanks, will do', ['commitment', 'thanks'], null],
  ])('%s', (text, signals, due) => {
    expect(sig(text)).toEqual({ signals, due });
  });
  it('isn’t fooled by counts, decimals, short words or sickness', () => {
    expect(sig('need it in 1-2 days').due).toBeNull();
    expect(sig('it costs 2.5 lakh')).toEqual({ signals: ['money'], due: null });
    expect(sig('sat down with them').signals).toEqual([]);
    expect(sig('I am ill').signals).toEqual([]);
    expect(sig('hiring update').signals).toEqual([]);
    expect(sig('Call with Fund North at 5pm today').signals).toEqual(['meeting', 'time']);
    expect(sig('Send the deck').signals).toEqual(['ask']);
  });
  it('mentions come from the source, not the words', () => {
    expect(sig('', { mentionsMe: true })).toEqual({ signals: ['mention'], due: null });
  });
});

describe('dueOf', () => {
  const due = (t, o) => dueOf(t, SAT, TZ, o);
  it('reads days in your time zone from when the message was sent', () => {
    expect(due('by eod')).toBe('2026-11-28');
    expect(due('day after tomorrow')).toBe('2026-11-30');
    expect(due('next week')).toBe('2026-11-30');
    expect(due('this weekend')).toBe('2026-11-28');
    expect(due('by Sat')).toBe('2026-11-28');
    expect(due('next saturday')).toBe('2026-12-05');
    expect(due('end of month')).toBe('2026-11-30');
    expect(due('3rd Jan')).toBe('2027-01-03');
    expect(due('Dec 25, 2026')).toBe('2026-12-25');
    expect(due('12/01')).toBe('2027-01-12');
    expect(due('12/01', { dateOrder: 'MDY' })).toBe('2026-12-01');
    expect(due('31/02')).toBeNull();
  });
  it('reads "kal" and "parso" as the future only in a promise or an ask', () => {
    expect(due('kal mila tha')).toBeNull();
    expect(due('kal bhej dena', { promise: true })).toBe('2026-11-29');
    expect(due('parso', { promise: true })).toBe('2026-11-30');
  });
  it('a late-night message is read in your zone, not UTC', () => {
    expect(dueOf('tomorrow', Date.parse('2026-11-28T23:30:00+05:30'), TZ)).toBe('2026-11-29');
    expect(dueOf('tomorrow', Date.parse('2026-11-28T23:30:00+05:30'), 'UTC')).toBe('2026-11-29');
    expect(dueOf('tomorrow', Date.parse('2026-11-29T02:00:00+05:30'), TZ)).toBe('2026-11-30');
  });
});

describe('chats, keys and times', () => {
  it('knows a chat’s kind from its id', () => {
    expect(['919876543210@s.whatsapp.net', '1203630@g.us', 'status@broadcast', '123@broadcast', '1@newsletter', '55@lid'].map(chatKind))
      .toEqual(['dm', 'group', 'status', 'broadcast', 'channel', 'dm']);
  });
  it('matches by name, id or phone number in any format', () => {
    const c = { jid: '919876543210@s.whatsapp.net', name: 'Rahul' };
    expect(matches(['rahul'], c)).toBe(true);
    expect(matches(['+91 98765 43210'], c)).toBe(true);
    expect(matches(['098765 43210'], c)).toBe(true);
    expect(matches(['Priya', '12345'], c)).toBe(false);
  });
  it('never sends a phone number as a name', () => {
    expect(nameOf('+91 98765 43210')).toBeNull();
    expect(nameOf('919876543210')).toBeNull();
    expect(nameOf('  Rahul ')).toBe('Rahul');
  });
  it('reads the bridge’s timestamps', () => {
    expect(parseTime('2026-11-28 10:00:00+05:30')).toBe(SAT);
    expect(parseTime('2026-11-28 10:00:00.123456789+05:30')).toBe(SAT + 123);
    expect(parseTime('2026-11-28T04:30:00Z')).toBe(SAT);
    expect(parseTime(SAT / 1000)).toBe(SAT);
    expect(parseTime(String(SAT))).toBe(SAT);
    expect(parseTime('yesterday')).toBeNull();
  });
  it('keys are stable, and differ by secret', () => {
    expect(chatKey(SECRET, '919876543210@s.whatsapp.net')).toMatch(/^c_[0-9a-f]{16}$/);
    expect(chatKey(SECRET, '919876543210@S.WHATSAPP.NET')).toBe(chatKey(SECRET, '919876543210@s.whatsapp.net'));
    expect(chatKey('e'.repeat(64), '919876543210@s.whatsapp.net')).not.toBe(chatKey(SECRET, '919876543210@s.whatsapp.net'));
  });
});

const raw = (extra = {}) => ({
  chatJid: '919876543210@s.whatsapp.net', chatName: 'Rahul', id: 'ABC123', at: SAT, fromMe: false, sender: '919876543210', senderName: 'Rahul',
  media: '', text: 'Can you send the deck by Friday?', mentionsMe: false, ...extra,
});

describe('shape', () => {
  const cfg = (o = {}) => readConfig({ timeZone: TZ, ...o });
  it('sends metadata and signals, never the words or the number', () => {
    const r = shape(raw(), cfg(), SECRET);
    expect(r.chat).toEqual({ key: chatKey(SECRET, '919876543210@s.whatsapp.net'), kind: 'dm', title: 'Rahul', excerpts: false });
    expect(r.message).toMatchObject({ dir: 'in', type: 'text', chars: 32, words: 7, signals: ['ask', 'question', 'time'], due: '2026-12-04', excerpt: null, sender: null });
    expect(JSON.stringify(r)).not.toMatch(/deck|9876543210|ABC123/);
  });
  it('sends an excerpt only for a listed chat, and only with a signal', () => {
    const c = cfg({ levels: { excerpts: ['Rahul'] } });
    expect(shape(raw(), c, SECRET).message.excerpt).toBe('Can you send the deck by Friday?');
    expect(shape(raw({ text: 'lol' }), c, SECRET).message.excerpt).toBeNull();
  });
  it('names a group’s sender by key and name, never number', () => {
    const r = shape(raw({ chatJid: '120363000@g.us', chatName: 'Team', sender: '919876543210', senderName: 'Rahul' }), cfg(), SECRET);
    expect(r.chat.kind).toBe('group');
    expect(r.message.sender).toMatch(/^p_[0-9a-f]{16}$/);
    expect(r.message.sender_name).toBe('Rahul');
  });
  it('leaves out status updates, skipped chats, kinds that are off, and anything too old', () => {
    expect(shape(raw({ chatJid: 'status@broadcast' }), cfg(), SECRET)).toBeNull();
    expect(shape(raw(), cfg({ chats: { skip: ['+91 98765 43210'] } }), SECRET)).toBeNull();
    expect(shape(raw(), cfg({ chats: { only: ['Priya'] } }), SECRET)).toBeNull();
    expect(shape(raw({ chatJid: '1@g.us' }), cfg({ chats: { groups: false } }), SECRET)).toBeNull();
    expect(shape(raw({ chatJid: '1@newsletter' }), cfg(), SECRET)).toBeNull();
    expect(shape(raw(), cfg(), SECRET, { since: SAT + 1 })).toBeNull();
  });
  it('with names off, sends no names; with signals off, only L1', () => {
    expect(shape(raw(), cfg({ levels: { names: false } }), SECRET).chat.title).toBeNull();
    expect(shape(raw(), cfg({ levels: { signals: false } }), SECRET).message).toMatchObject({ signals: [], due: null });
  });
});

describe('config and batches', () => {
  it('fills in defaults, clamps numbers and reads the key from the environment', () => {
    const c = readConfig({ token: 'env:MY_KEY', backfillDays: 9999, automations: { reply: { afterHours: 0 }, promise: null } }, { MY_KEY: 'wa_x' });
    expect(c).toMatchObject({ token: 'wa_x', backfillDays: 365, retentionDays: 60, dateOrder: 'DMY', levels: { names: true, signals: true, excerpts: [] } });
    expect(c.automations).toMatchObject({ reply: { afterHours: 0.25, maxAgeHours: 48 }, promise: null, maxOpen: 8 });
    expect(rulesOf(readConfig({ automations: null }))).toBeNull();
  });
  it('makes batches the app reads as they are', () => {
    const cfg = readConfig({ timeZone: TZ, levels: { excerpts: ['Rahul'] } });
    const recs = Array.from({ length: 501 }, (_, i) => shape(raw({ id: `id${i}`, at: Date.now() - 60000 }), cfg, SECRET));
    const batches = batchesOf(recs, cfg);
    expect(batches.map(b => b.messages.length)).toEqual([500, 1]);
    const read = readBatch(JSON.parse(JSON.stringify(batches[0])));
    expect(read.ok && read.dropped).toBe(0);
    expect(read.ok && read.batch.messages[0].excerpt).toBe('Can you send the deck by Friday?');
    expect(read.ok && read.batch.rules).toMatchObject({ reply: { after_hours: 4, any: false }, promise: { undated: false }, max_open: 8 });
    expect(read.ok && read.batch.source).toMatchObject({ source: 'whatsapp-bridge', tz: TZ, levels: { excerpts: 1 } });
    expect(batchesOf([], cfg)).toEqual([expect.objectContaining({ chats: [], messages: [] })]);
  });
  it('reads NDJSON from other bridges', () => {
    expect(fromNdjson('{"chat":"team-1","chat_kind":"group","chat_name":"Team","id":"x1","at":"2026-11-28T10:00:00+05:30","text":"hi @me","mentions_me":true}'))
      .toMatchObject({ chatJid: 'team-1@g.us', id: 'x1', at: SAT, mentionsMe: true, fromMe: false });
    expect(fromNdjson('not json')).toBeNull();
    expect(fromNdjson('{"chat":"a"}')).toBeNull();
  });
});

/* ---------- the bridge's database and a whole run ---------- */

let sqlite;
try { sqlite = (await import('node:sqlite')).DatabaseSync; } catch { /* Node without node:sqlite: skip these */ }
const withSqlite = sqlite ? describe : describe.skip;

/** A messages.db and whatsapp.db as the whatsapp-mcp bridge makes them. */
function fixture(dir) {
  const db = new sqlite(join(dir, 'messages.db'));
  db.exec(`CREATE TABLE chats (jid TEXT PRIMARY KEY, name TEXT, last_message_time TIMESTAMP);
    CREATE TABLE messages (id TEXT, chat_jid TEXT, sender TEXT, content TEXT, timestamp TIMESTAMP, is_from_me BOOLEAN, media_type TEXT,
      filename TEXT, url TEXT, media_key BLOB, file_sha256 BLOB, file_enc_sha256 BLOB, file_length INTEGER, PRIMARY KEY (id, chat_jid))`);
  const go = ms => new Date(ms + 5.5 * 3600e3).toISOString().replace('T', ' ').replace(/\.\d+Z$/, '+05:30');
  const now = Date.now();
  db.prepare('INSERT INTO chats VALUES (?, ?, ?)').run('919876543210@s.whatsapp.net', '919876543210', go(now));
  db.prepare('INSERT INTO chats VALUES (?, ?, ?)').run('120363000@g.us', 'Team Alpha', go(now));
  db.prepare('INSERT INTO chats VALUES (?, ?, ?)').run('status@broadcast', null, go(now));
  const add = db.prepare('INSERT INTO messages (id, chat_jid, sender, content, timestamp, is_from_me, media_type) VALUES (?, ?, ?, ?, ?, ?, ?)');
  add.run('OLD1', '919876543210@s.whatsapp.net', '919876543210', 'ancient history', go(now - 30 * 864e5), 0, '');
  add.run('M1', '919876543210@s.whatsapp.net', '919876543210', 'Can you send the secret deck by Friday?', go(now - 6 * 3600e3), 0, '');
  add.run('M2', '919876543210@s.whatsapp.net', '911111111111', 'Sure, will send tomorrow', go(now - 5 * 3600e3), 1, '');
  add.run('M3', '120363000@g.us', '918888888888', 'Standup at 10:30?', go(now - 4 * 3600e3), 0, '');
  add.run('M4', '120363000@g.us', '918888888888', '', go(now - 3 * 3600e3), 0, 'image');
  add.run('S1', 'status@broadcast', '917777777777', 'my holiday pics', go(now - 3600e3), 0, 'image');
  db.close();
  const c = new sqlite(join(dir, 'whatsapp.db'));
  c.exec('CREATE TABLE whatsmeow_contacts (our_jid TEXT, their_jid TEXT, first_name TEXT, full_name TEXT, push_name TEXT, business_name TEXT)');
  c.prepare('INSERT INTO whatsmeow_contacts VALUES (?, ?, ?, ?, ?, ?)').run('me', '919876543210@s.whatsapp.net', 'Rahul', 'Rahul Sharma', 'rahul', null);
  c.prepare('INSERT INTO whatsmeow_contacts VALUES (?, ?, ?, ?, ?, ?)').run('me', '918888888888@s.whatsapp.net', null, null, 'Priya', null);
  c.close();
  return { db: join(dir, 'messages.db'), add: (...a) => { const d = new sqlite(join(dir, 'messages.db')); d.prepare('INSERT INTO messages (id, chat_jid, sender, content, timestamp, is_from_me, media_type) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...a); d.close(); }, go };
}

withSqlite('the bridge and a whole run', () => {
  let dir, fx, server, port, posts = [], answer = 200;
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'lis-wa-'));
    fx = fixture(dir);
    server = createServer((req, res) => {
      let body = '';
      req.on('data', d => { body += d; });
      req.on('end', () => {
        posts.push({ auth: req.headers.authorization, url: req.url, body: JSON.parse(body) });
        res.writeHead(answer, { 'content-type': 'application/json' });
        res.end(JSON.stringify(answer === 200 ? { ok: true, stored: 1, skipped: 0, tasks: { made: [], closed: [] } } : { message: 'down' }));
      });
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    port = server.address().port;
    writeFileSync(join(dir, 'config.json'), JSON.stringify({
      server: `http://127.0.0.1:${port}`, token: 'wa_' + 't'.repeat(43), timeZone: TZ,
      source: { type: 'bridge', messagesDb: fx.db }, levels: { excerpts: ['Team Alpha'] }, everySeconds: 5,
    }));
  });
  afterAll(() => { server?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

  const collect = (...a) => {
    const env = { ...process.env, LIS_WHATSAPP_HOME: dir };
    for (const k of ['HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy', 'NODE_USE_ENV_PROXY']) delete env[k];
    return run(process.execPath, [new URL('./collect.mjs', import.meta.url).pathname, ...a], { env, timeout: 30000 });
  };

  it('reads the bridge’s messages with contact names, oldest first', async () => {
    const { openBridge } = await import('./bridge.mjs');
    const b = await openBridge({ messagesDb: fx.db });
    const page = b.read(0, 10);
    expect(page.messages.map(m => m.id)).toEqual(['OLD1', 'M1', 'M2', 'M3', 'M4', 'S1']);
    expect(page.messages[1]).toMatchObject({ chatName: 'Rahul Sharma', fromMe: false, media: '' });
    expect(page.messages[3]).toMatchObject({ chatName: 'Team Alpha', senderName: 'Priya' });
    expect(b.stats()).toMatchObject({ messages: 6, chats: { dm: 1, group: 1, status: 1 }, names: 2 });
    b.close();
  });

  it('a run sends L1 and L2 only, leaves out the old and the status updates, and remembers where it got to', async () => {
    await collect('run', '--once');
    expect(posts).toHaveLength(1);
    const { auth, url, body } = posts[0];
    expect(url).toBe('/api/whatsapp/ingest');
    expect(auth).toBe(`Bearer wa_${'t'.repeat(43)}`);
    expect(body.messages).toHaveLength(4);
    const wire = JSON.stringify(body);
    expect(wire).not.toMatch(/secret deck|ancient|holiday|9876543210|8888888888|M1|M2/);
    const dm = body.chats.find(c => c.kind === 'dm');
    // The bridge names this DM by its number; the collector sends the contact's name instead, never the number.
    expect(dm.title).toBe('Rahul Sharma');
    expect(body.messages.map(m => [m.dir, m.signals])).toEqual([
      ['in', ['ask', 'question', 'time']], ['out', ['commitment', 'time']], ['in', ['meeting', 'question', 'time']], ['in', []],
    ]);
    expect(body.messages[2]).toMatchObject({ sender_name: 'Priya', excerpt: 'Standup at 10:30?' });
    expect(body.messages[3]).toMatchObject({ type: 'image', chars: 0, excerpt: null });
    expect(readBatch(body).ok).toBe(true);
    // Run again: nothing new, so only a heartbeat.
    await collect('run', '--once');
    expect(posts).toHaveLength(2);
    expect(posts[1].body.messages).toEqual([]);
    expect(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).cursor.bridge).toMatchObject({ rowid: 6, backfilling: false });
  });

  it('keeps what it couldn’t send, and sends it next time', async () => {
    fx.add('M5', '919876543210@s.whatsapp.net', '919876543210', 'Pls call', fx.go(Date.now() - 60000), 0, '');
    answer = 500;
    const { stderr } = await collect('run', '--once');
    expect(stderr).toMatch(/couldn't send \(500: down\); 1 kept for later/);
    expect(readFileSync(join(dir, 'outbox.jsonl'), 'utf8').trim().split('\n')).toHaveLength(1);
    answer = 200;
    await collect('run', '--once');
    expect(posts.at(-1).body.messages).toEqual([expect.objectContaining({ signals: ['ask', 'meeting'] })]);
    expect(readFileSync(join(dir, 'outbox.jsonl'), 'utf8')).toBe('');
  });

  it('a dry run prints what it would send and sends nothing', async () => {
    const before = posts.length;
    const home = mkdtempSync(join(tmpdir(), 'lis-wa-dry-'));
    writeFileSync(join(home, 'config.json'), JSON.stringify({ source: { messagesDb: fx.db }, timeZone: TZ }));
    const env = { ...process.env, LIS_WHATSAPP_HOME: home };
    const { stdout } = await run(process.execPath, [new URL('./collect.mjs', import.meta.url).pathname, 'run', '--dry-run', '--once'], { env, timeout: 30000 });
    const batch = JSON.parse(stdout.trim().split('\n')[0]);
    expect(batch.messages.length).toBeGreaterThan(0);
    expect(posts.length).toBe(before);
    rmSync(home, { recursive: true, force: true });
  });

  it('init makes a private config and prints the SQL for its key', async () => {
    const home = mkdtempSync(join(tmpdir(), 'lis-wa-init-'));
    const env = { ...process.env, LIS_WHATSAPP_HOME: home };
    const { stdout } = await run(process.execPath, [new URL('./collect.mjs', import.meta.url).pathname, 'init', '--server', 'https://x.example/', '--bridge', dir], { env });
    const cfg = JSON.parse(readFileSync(join(home, 'config.json'), 'utf8'));
    expect(cfg).toMatchObject({ server: 'https://x.example', source: { type: 'bridge', messagesDb: fx.db } });
    expect(cfg.token).toMatch(/^wa_[A-Za-z0-9_-]{43}$/);
    const { createHash } = await import('node:crypto');
    expect(stdout).toContain(`select private.set_whatsapp_key_hash('${createHash('sha256').update(cfg.token).digest('hex')}');`);
    const { statSync } = await import('node:fs');
    expect(statSync(join(home, 'config.json')).mode & 0o077).toBe(0);
    rmSync(home, { recursive: true, force: true });
  });
});
