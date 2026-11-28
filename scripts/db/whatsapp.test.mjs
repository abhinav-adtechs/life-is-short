// WhatsApp (supabase/migrations/0013) against the real migrations in PGlite: who can call what, what a batch stores
// and drops, each chat's state, what the automations may touch, and what a connection to Claude reads.
import { beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import { as, migrated } from './pglite.mjs';
import { evaluate } from '../backup/checks.mjs';
import { planAutomations, putRow, readRules } from '../../lib/whatsapp.ts';

const OWNER = '33333333-3333-3333-3333-333333333333';
const KEY = 'w'.repeat(40);
const TOKEN = 'wa_' + 'k'.repeat(43);
const sha = s => createHash('sha256').update(s).digest('hex');
const s256 = v => createHash('sha256').update(v).digest('base64url');
const rand = () => randomBytes(32).toString('base64url');
const nowS = () => Math.floor(Date.now() / 1000);
const me = { sub: OWNER, role: 'authenticated', session_id: 'cccccccc-0000-0000-0000-000000000001', aal: 'aal2',
  amr: [{ method: 'password', timestamp: nowS() - 60 }, { method: 'totp', timestamp: nowS() - 60 }] };

let db;
const one = async (role, claims, q, params) => Object.values((await as(db, role, claims, q, params)).rows[0])[0];
const server = (q, params) => one('anon', {}, q, params);
const ingest = (batch, token = TOKEN) => server('select public.wa_ingest($1, $2, $3::jsonb)', [KEY, sha(token), JSON.stringify(batch)]);
const state = () => server('select public.wa_state($1, $2)', [KEY, sha(TOKEN)]);
const put = (rows, closed = []) => server('select public.wa_put($1, $2, $3::jsonb, $4)', [KEY, sha(TOKEN), JSON.stringify(rows), closed]);

const H = n => n.toString(16).padStart(16, '0');
const chat = (n, extra = {}) => ({ key: `c_${H(n)}`, kind: 'dm', title: `Chat ${n}`, excerpts: false, ...extra });
const MIN = 60000, HOUR = 60 * MIN;
let seq = 0;
const msg = (c, dir, ago, extra = {}) => ({
  chat: `c_${H(c)}`, key: `m_${(++seq).toString(16).padStart(20, '0')}`, at: Date.now() - ago, dir, sender: null, sender_name: null,
  type: 'text', chars: 20, words: 4, signals: [], due: null, excerpt: null, ...extra,
});
const task = (id, extra = {}) => ({ id, title: 'Reply to Chat 1', notes: 'n', priority: 2, minutes: 15, due: null, created: 1, sort_order: 1,
  label: null, goal: null, updated_at: 1, ...extra });

/** A connection to Claude (0009), the same way the consent screen and token endpoint make one. */
async function connect() {
  await db.query('select private.set_mcp_key_hash($1)', [sha(KEY)]);
  const code = rand(), verifier = rand(), access = rand();
  await one('authenticated', me, 'select public.mcp_authorize($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [KEY, sha(code), 'lis_client_wa', 'Claude', 'https://claude.ai/api/mcp/auth_callback', s256(verifier), 'https://x.example/mcp', 'tasks', 'Asia/Kolkata']);
  await server('select public.mcp_redeem($1, $2, $3, $4, $5, $6, $7)',
    [KEY, sha(code), 'lis_client_wa', 'https://claude.ai/api/mcp/auth_callback', s256(verifier), sha(access), sha(rand())]);
  return access;
}

beforeAll(async () => {
  db = await migrated();
  await db.exec(`insert into auth.users (id, email) values ('${OWNER}', 'me@example.com')`);
  await db.query('select private.set_mcp_key_hash($1)', [sha(KEY)]);
  await db.query(`insert into public.tasks (user_id, id, title, priority, minutes, status, created, sort_order)
    values ($1, 'mine', 'Write the report', 1, 60, 'open', 1, 1)`, [OWNER]);
}, 60000);

describe('setting up the collector', () => {
  it('takes the key’s sha256 once, in the SQL editor', async () => {
    expect((await db.query('select private.set_whatsapp_key_hash($1) as r', ['nope'])).rows[0].r).toMatch(/64 hex/);
    expect((await db.query('select private.set_whatsapp_key_hash($1, $2) as r', [sha(TOKEN), 'someone@else.com'])).rows[0].r).toMatch(/no account/);
    expect((await db.query('select private.set_whatsapp_key_hash($1) as r', [sha(TOKEN)])).rows[0].r).toBe('ok');
    await expect(as(db, 'anon', {}, 'select private.set_whatsapp_key_hash($1)', [sha(TOKEN)])).rejects.toThrow(/permission denied/);
    await expect(as(db, 'authenticated', me, 'select private.set_whatsapp_key_hash($1)', [sha(TOKEN)])).rejects.toThrow(/permission denied/);
  });
  it('the collector’s functions want the server key and the collector’s key', async () => {
    await expect(server('select public.wa_ingest($1, $2, $3::jsonb)', ['x'.repeat(40), sha(TOKEN), '{}'])).rejects.toThrow(/wrong server key/);
    await expect(ingest({ chats: [], messages: [] }, 'wa_' + 'z'.repeat(43))).rejects.toThrow(/invalid token/);
    await expect(as(db, 'authenticated', me, 'select public.wa_state($1, $2)', [KEY, sha(TOKEN)])).rejects.toThrow(/permission denied/);
    await expect(as(db, 'anon', {}, 'select * from private.wa_messages')).rejects.toThrow(/permission denied/);
    await expect(as(db, 'authenticated', me, 'select * from private.wa_chats')).rejects.toThrow(/permission denied/);
  });
});

describe('a batch', () => {
  it('stores chats and messages, and notes when the collector was last seen', async () => {
    const out = await ingest({ source: { collector: '0.1.0', tz: 'Asia/Kolkata' }, retention_days: 30, rules: { max_open: 5 },
      chats: [chat(1), chat(2, { kind: 'group', title: 'Team' })],
      messages: [msg(1, 'in', 10 * MIN, { signals: ['question', 'ask'] }), msg(2, 'in', 5 * MIN, { sender_name: 'Priya' })] });
    expect(out).toEqual({ stored: 2, chats: 2, skipped: 0, pruned: 0 });
    const k = (await db.query('select last_seen_at, source, rules, retention_days from private.wa_keys')).rows[0];
    expect(k.last_seen_at).not.toBeNull();
    expect(k).toMatchObject({ source: { collector: '0.1.0' }, rules: { max_open: 5 }, retention_days: 30 });
  });
  it('drops words from a chat that isn’t listed for excerpts, and messages for a chat it doesn’t know', async () => {
    const out = await ingest({ chats: [chat(3, { excerpts: true }), chat(4)],
      messages: [msg(3, 'in', MIN, { excerpt: 'Can you send the deck?' }), msg(4, 'in', MIN, { excerpt: 'Secret words' }), msg(99, 'in', MIN)] });
    expect(out).toMatchObject({ stored: 2, skipped: 1 });
    const rows = (await db.query(`select chat_key, excerpt from private.wa_messages where chat_key in ($1, $2) order by chat_key`, [`c_${H(3)}`, `c_${H(4)}`])).rows;
    expect(rows).toEqual([{ chat_key: `c_${H(3)}`, excerpt: 'Can you send the deck?' }, { chat_key: `c_${H(4)}`, excerpt: null }]);
  });
  it('drops and prunes anything older than the retention', async () => {
    await db.query(`insert into private.wa_messages (user_id, chat_key, msg_key, at, dir, type) values ($1, $2, 'm_000000000000000000ff', now() - interval '40 days', 'in', 'text')`, [OWNER, `c_${H(1)}`]);
    const out = await ingest({ retention_days: 30, chats: [chat(1)], messages: [msg(1, 'in', 35 * 24 * HOUR)] });
    expect(out).toMatchObject({ stored: 0, skipped: 1, pruned: 1 });
  });
  it('the table still checks every row: keys, kinds, types and signals', async () => {
    await expect(ingest({ chats: [chat(1, { key: '+919876543210' })], messages: [] })).rejects.toThrow(/check/);
    await expect(ingest({ chats: [chat(1, { kind: 'secret' })], messages: [] })).rejects.toThrow(/check/);
    await expect(ingest({ chats: [chat(1)], messages: [msg(1, 'in', MIN, { signals: ['gossip'] })] })).rejects.toThrow(/check/);
    await expect(ingest({ chats: [chat(1)], messages: [msg(1, 'in', MIN, { excerpt: 'x'.repeat(400) })] })).resolves.toMatchObject({ stored: 1 });
    await expect(ingest({ chats: [], messages: Array.from({ length: 1001 }, () => msg(1, 'in', MIN)) })).rejects.toThrow(/up to 500 chats and 1000 messages/);
  });
});

describe('each chat’s state', () => {
  it('knows what came in since your last reply, and what you asked last', async () => {
    await ingest({ chats: [chat(10, { excerpts: true }), chat(11)], messages: [
      msg(10, 'out', 5 * HOUR), msg(10, 'in', 3 * HOUR, { signals: ['question'], excerpt: 'Deck by Friday?', due: '2026-12-04' }),
      msg(10, 'in', 2 * HOUR, { signals: ['thanks'] }), msg(10, 'in', HOUR, { signals: ['ask', 'urgent'], excerpt: 'Pls send asap' }),
      msg(11, 'in', 4 * HOUR), msg(11, 'out', 30 * MIN, { signals: ['question'] }),
    ] });
    const chats = (await state()).chats;
    const a = chats.find(c => c.key === `c_${H(10)}`), b = chats.find(c => c.key === `c_${H(11)}`);
    expect(a).toMatchObject({ last_dir: 'in', unanswered: 3, unanswered_acks: 1, unanswered_due: '2026-12-04',
      unanswered_signals: ['ask', 'question', 'thanks', 'urgent'], unanswered_excerpts: ['Deck by Friday?', 'Pls send asap'] });
    expect(a.unanswered_since).toBeLessThan(a.last_at);
    expect(a.last_out_at).toBeLessThan(a.unanswered_since);
    expect(b).toMatchObject({ last_dir: 'out', unanswered: 0, unanswered_since: null, last_out_signals: ['question'] });
    // Newest first.
    expect(chats.findIndex(c => c.key === `c_${H(11)}`)).toBeLessThan(chats.findIndex(c => c.key === `c_${H(10)}`));
  });
  it('lists what you promised', async () => {
    await ingest({ chats: [chat(12)], messages: [msg(12, 'out', HOUR, { signals: ['commitment', 'time'], due: '2026-12-01' })] });
    expect((await state()).promises.find(p => p.chat === `c_${H(12)}`)).toMatchObject({ dir: 'out', due: '2026-12-01', title: 'Chat 12' });
  });
});

describe('the automations', () => {
  it('make their own tasks once, and never touch any other', async () => {
    expect(await put([task('wa-r-0000000000000001-abc')])).toEqual({ made: 1, closed: 0 });
    expect(await put([task('wa-r-0000000000000001-abc', { title: 'Changed' })])).toEqual({ made: 0, closed: 0 });
    const t = (await db.query(`select title, status, raw, start from public.tasks where id = 'wa-r-0000000000000001-abc'`)).rows[0];
    expect(t).toEqual({ title: 'Reply to Chat 1', status: 'open', raw: '', start: null });
    await expect(put([task('mine')])).rejects.toThrow(/only touch their own/);
    await expect(put([], ['mine'])).rejects.toThrow(/only touch their own/);
    expect((await state()).tasks).toEqual([{ id: 'wa-r-0000000000000001-abc', status: 'open', title: 'Reply to Chat 1' }]);
  });
  it('tick one off once: reopened, it stays open', async () => {
    expect(await put([], ['wa-r-0000000000000001-abc'])).toEqual({ made: 0, closed: 1 });
    expect((await db.query(`select status from public.tasks where id = 'wa-r-0000000000000001-abc'`)).rows[0].status).toBe('done');
    await db.query(`update public.tasks set status = 'open' where id = 'wa-r-0000000000000001-abc'`);
    expect(await put([], ['wa-r-0000000000000001-abc'])).toEqual({ made: 0, closed: 0 });
    expect((await state()).made.find(m => m.id === 'wa-r-0000000000000001-abc').closed_at).not.toBeNull();
  });
  it('don’t make again a task you deleted', async () => {
    await put([task('wa-p-00000000000000000001')]);
    await db.query(`delete from public.tasks where id = 'wa-p-00000000000000000001'`);
    expect(await put([task('wa-p-00000000000000000001')])).toEqual({ made: 0, closed: 0 });
    expect((await db.query(`select count(*)::int as n from public.tasks where id = 'wa-p-00000000000000000001'`)).rows[0].n).toBe(0);
  });
});

describe('the automations, end to end with lib/whatsapp.ts', () => {
  const RULES = readRules({ reply: { after_hours: 4 }, promise: {}, max_open: 8 });
  const cycle = async () => {
    const plan = planAutomations(await state(), RULES, Date.now(), 'Asia/Kolkata');
    if (plan.make.length || plan.close.length) await put(plan.make.map(putRow), plan.close);
    return plan;
  };
  const taskRow = id => db.query('select title, status, due, priority, notes from public.tasks where id = $1', [id]).then(r => r.rows[0]);
  it('make "Reply to …" for someone left waiting, tick it off when you reply, and make "Promised …"', async () => {
    await ingest({ chats: [chat(20, { title: 'Rahul', excerpts: true })], messages: [
      msg(20, 'out', 30 * HOUR), msg(20, 'in', 6 * HOUR, { signals: ['question', 'time'], due: '2026-12-04', excerpt: 'Deck by Friday?' }),
    ] });
    const first = await cycle();
    const reply = first.make.find(t => t.title === 'Reply to Rahul');
    expect(reply).toBeDefined();
    expect(await taskRow(reply.id)).toMatchObject({ status: 'open', due: expect.anything(), priority: 2 });
    expect((await taskRow(reply.id)).notes).toContain('“Deck by Friday?”');
    // Nothing new: nothing made twice.
    expect((await cycle()).make.map(t => t.id)).not.toContain(reply.id);
    // You reply, with a promise for tomorrow.
    await ingest({ chats: [chat(20, { title: 'Rahul', excerpts: true })], messages: [
      msg(20, 'out', 10 * MIN, { signals: ['commitment', 'time'], due: '2026-12-01', excerpt: 'Will send it tomorrow' }),
    ] });
    const second = await cycle();
    expect(second.close).toEqual([reply.id]);
    expect((await taskRow(reply.id)).status).toBe('done');
    expect(second.make).toEqual([expect.objectContaining({ title: 'Promised Rahul: Will send it tomorrow', due: '2026-12-01' })]);
    expect(await taskRow(second.make[0].id)).toMatchObject({ status: 'open', title: 'Promised Rahul: Will send it tomorrow' });
    expect((await cycle())).toEqual({ make: [], close: [] });
  });
});

describe('a connection to Claude', () => {
  let access;
  beforeAll(async () => { access = await connect(); });
  it('reads the status, chats and messages, and nothing without a live token', async () => {
    const st = await server('select public.mcp_wa_status($1, $2)', [KEY, sha(access)]);
    expect(st).toMatchObject({ connected: true, retention_days: 60, source: {} });
    expect(st.messages).toBeGreaterThan(5);
    const chats = await server('select public.mcp_wa_chats($1, $2, $3, $4, $5)', [KEY, sha(access), Date.now() - 864e5, null, 2]);
    expect(chats).toHaveLength(2);
    const one10 = await server('select public.mcp_wa_chats($1, $2, $3, $4, $5)', [KEY, sha(access), 0, [`c_${H(10)}`], 10]);
    expect(one10.map(c => c.key)).toEqual([`c_${H(10)}`]);
    const asks = await server('select public.mcp_wa_messages($1, $2, $3, $4, $5, $6, $7)', [KEY, sha(access), 0, null, ['ask'], 'in', 10]);
    expect(asks.length).toBeGreaterThan(0);
    expect(asks.every(m => m.signals.includes('ask') && m.dir === 'in')).toBe(true);
    await expect(server('select public.mcp_wa_status($1, $2)', [KEY, sha(rand())])).rejects.toThrow(/invalid token/);
  });
});

describe('forgetting', () => {
  it('deletes everything WhatsApp and the collector’s key, and leaves your tasks', async () => {
    const count = async () => (await db.query(`select count(*)::int as n from public.tasks where id like 'wa-%'`)).rows[0].n;
    const before = await count();
    expect(before).toBeGreaterThan(0);
    expect((await db.query('select private.forget_whatsapp() as r')).rows[0].r).toBe('ok');
    for (const t of ['wa_keys', 'wa_chats', 'wa_messages', 'wa_made']) {
      expect((await db.query(`select count(*)::int as n from private.${t}`)).rows[0].n, t).toBe(0);
    }
    await expect(ingest({ chats: [], messages: [] })).rejects.toThrow(/invalid token/);
    expect(await count()).toBe(before);
  });
});

describe('the weekly check', () => {
  it('lets the collector’s and the connection’s WhatsApp functions through, and nothing else', async () => {
    const snap = (await db.query('select audit.snapshot() as s')).rows[0].s;
    expect(snap.anon_functions).toEqual(expect.arrayContaining(['wa_ingest', 'wa_state', 'wa_put', 'mcp_wa_status', 'mcp_wa_chats', 'mcp_wa_messages']));
    const { findings } = evaluate({ primary: snap, backup: snap, ownerSha: sha('me@example.com') });
    expect(findings.filter(f => f.check.endsWith(':functions'))).toEqual([]);
  });
});
