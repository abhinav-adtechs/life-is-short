import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const mcpRpc = vi.fn();
vi.mock('./mcp/db', () => ({ mcpRpc }));

const saved = { key: process.env.MCP_SERVER_KEY, url: process.env.NEXT_PUBLIC_SUPABASE_URL, anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY };
process.env.MCP_SERVER_KEY = 'k'.repeat(44);
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.example.com';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
afterAll(() => {
  for (const [k, v] of [['MCP_SERVER_KEY', saved.key], ['NEXT_PUBLIC_SUPABASE_URL', saved.url], ['NEXT_PUBLIC_SUPABASE_ANON_KEY', saved.anon]] as const) {
    if (v == null) delete process.env[k]; else process.env[k] = v;
  }
});

const { ingestEndpoint } = await import('./whatsapp');
const { sha256hex } = await import('./mcp/oauth');

const NOW = Date.parse('2026-11-28T12:00:00+05:30');
const H = 3600e3;
const TOKEN = 'wa_' + 'x'.repeat(43);
const C1 = 'c_00000000000000a1';
const batch = (extra: Record<string, unknown> = {}) => ({
  v: 1, source: { collector: '0.1.0', source: 'whatsapp-bridge', tz: 'Asia/Kolkata', levels: { names: true, signals: true, excerpts: 0 } },
  chats: [{ key: C1, kind: 'dm', title: 'Rahul', excerpts: false }],
  messages: [{ chat: C1, key: 'm_000000000000000000b1', at: NOW - H, dir: 'in', type: 'text', chars: 9, words: 2, signals: ['question'], due: null, excerpt: 'dropped' }],
  rules: null, retention_days: 60, ...extra,
});
const post = (body: unknown, token: string | null = TOKEN) => new Request('https://tasks.example.com/api/whatsapp/ingest', {
  method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
});
const STORED = { stored: 1, chats: 1, skipped: 0, pruned: 0 };

beforeEach(() => { mcpRpc.mockReset(); });

describe('POST /api/whatsapp/ingest', () => {
  it('wants the collector’s key, and JSON that’s a batch', async () => {
    expect((await ingestEndpoint(post(batch(), null), NOW)).status).toBe(401);
    expect((await ingestEndpoint(post(batch(), 'xx_not_a_collector_key_0000000000000000'), NOW)).status).toBe(401);
    expect((await ingestEndpoint(post('{nope'), NOW)).status).toBe(400);
    const bad = await ingestEndpoint(post({ ...batch(), v: 9 }), NOW);
    expect(bad.status).toBe(400);
    expect((await bad.json()).message).toMatch(/version/);
    expect((await ingestEndpoint(post('x'.repeat(1_100_000)), NOW)).status).toBe(413);
    expect(mcpRpc).not.toHaveBeenCalled();
  });
  it('stores the batch under the key’s sha256, without words from a chat not listed for them', async () => {
    mcpRpc.mockResolvedValueOnce(STORED);
    const res = await ingestEndpoint(post(batch()), NOW);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, ...STORED, tasks: { made: [], closed: [] } });
    expect(mcpRpc).toHaveBeenCalledTimes(1);
    const [fn, args] = mcpRpc.mock.calls[0];
    expect(fn).toBe('wa_ingest');
    expect(args.p_token_sha256).toBe(sha256hex(TOKEN));
    expect(args.p_batch.messages[0]).toMatchObject({ key: 'm_000000000000000000b1', excerpt: null });
  });
  it('runs the automations the batch asks for, and saves what they make and close', async () => {
    const rules = { reply: { after_hours: 4 }, max_open: 8 };
    const waiting = {
      key: C1, kind: 'dm', title: 'Rahul', excerpts: false, last_at: NOW - 5 * H, last_dir: 'in', last_in_at: NOW - 5 * H, last_out_at: NOW - 30 * H,
      messages_in: 1, messages_out: 0, questions: 1, unanswered: 1, unanswered_acks: 0, unanswered_since: NOW - 5 * H, unanswered_due: null,
      unanswered_signals: ['question'], unanswered_from: [], unanswered_excerpts: [], last_out_signals: [], last_out_excerpt: null,
    };
    mcpRpc.mockResolvedValueOnce(STORED)
      .mockResolvedValueOnce({ chats: [waiting], promises: [], tasks: [], made: [] })
      .mockResolvedValueOnce({ made: 1, closed: 0 });
    const res = await ingestEndpoint(post(batch({ rules })), NOW);
    const out = await res.json();
    expect(out.tasks.made).toEqual([expect.stringMatching(/^wa-r-00000000000000a1-/)]);
    expect(mcpRpc.mock.calls.map(c => c[0])).toEqual(['wa_ingest', 'wa_state', 'wa_put']);
    expect(mcpRpc.mock.calls[2][1].p_rows[0]).toMatchObject({ title: 'Reply to Rahul', priority: 2, minutes: 15 });
  });
  it('says what to do when the database doesn’t know the key or the migration', async () => {
    mcpRpc.mockRejectedValueOnce(new Error('wa_ingest: wa: invalid token'));
    const a = await ingestEndpoint(post(batch()), NOW);
    expect(a.status).toBe(401);
    expect((await a.json()).message).toMatch(/collect\.mjs init/);
    mcpRpc.mockRejectedValueOnce(new Error('wa_ingest: Could not find the function public.wa_ingest'));
    const b = await ingestEndpoint(post(batch()), NOW);
    expect(b.status).toBe(503);
    expect((await b.json()).message).toMatch(/0013_whatsapp\.sql/);
  });
});
