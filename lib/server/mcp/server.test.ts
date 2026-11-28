import { describe, expect, it, vi } from 'vitest';
import type { TaskRepo } from '../../repo/types';

vi.mock('server-only', () => ({}));
const settings: Record<string, unknown> = {};
const rows: Record<string, unknown>[] = [];
const repo: TaskRepo = {
  kind: 'supabase',
  async list() { return rows as never; },
  async put() { throw new Error('read only here'); },
  async remove() { throw new Error('read only here'); },
  subscribe() { return () => undefined; },
  async getSetting<T>(k: string) { return (settings[k] ?? null) as T | null; },
  async setSetting() { throw new Error('read only here'); },
};
const H = 3600e3;
const wa = {
  status: async () => ({ connected: true, last_seen_at: Date.now() - 60000, source: { collector: '0.1.0', levels: { names: true, signals: true, excerpts: 1 } },
    rules: null, retention_days: 60, chats: 2, messages: 9, oldest_at: Date.now() - 864e5, newest_at: Date.now() - H }),
  chats: async () => [{
    key: 'c_00000000000000a1', kind: 'dm', title: 'Rahul', excerpts: true, last_at: Date.now() - 2 * H, last_dir: 'in', last_in_at: Date.now() - 2 * H,
    last_out_at: Date.now() - 9 * H, messages_in: 3, messages_out: 1, questions: 1, unanswered: 2, unanswered_acks: 0, unanswered_since: Date.now() - 3 * H,
    unanswered_due: null, unanswered_signals: ['question'], unanswered_from: [], unanswered_excerpts: ['Deck by Friday?'], last_out_signals: [], last_out_excerpt: null,
  }],
  messages: async () => [{ chat: 'c_00000000000000a1', title: 'Rahul', kind: 'dm', key: 'm_000000000000000000a1', at: Date.now() - 2 * H, dir: 'out', sender: null,
    type: 'text', chars: 30, words: 6, signals: ['commitment', 'time'], due: null, excerpt: 'Will send it by Friday' }],
};
vi.mock('./db', () => ({ connectionRepo: () => repo, connectionWa: () => wa }));

const { InMemoryTransport } = await import('@modelcontextprotocol/server');
const { buildServer } = await import('./server');

/** A client for the real server, over an in-memory pair: initialize, then one request at a time. */
async function connect() {
  const [client, server] = InMemoryTransport.createLinkedPair();
  const waiting = new Map<number, (m: Record<string, unknown>) => void>();
  client.onmessage = m => { const r = m as Record<string, unknown>; if (typeof r.id === 'number') waiting.get(r.id)?.(r); };
  await buildServer({ token: 'test', clientId: 'test', scopes: [], extra: { tz: 'Asia/Kolkata' } }).connect(server);
  await client.start();
  let n = 0;
  const call = (method: string, params: unknown) => new Promise<Record<string, unknown>>(done => {
    const id = ++n;
    waiting.set(id, done);
    void client.send({ jsonrpc: '2.0', id, method, params } as never);
  });
  await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  await client.send({ jsonrpc: '2.0', method: 'notifications/initialized' } as never);
  return call;
}

const G = (id: string, title: string, parent: string | null, extra: Record<string, unknown> = {}) => ({
  id, title, section: null, results: [], by: null, status: 'active', created: 1, closedAt: null, updatedAt: 1, ...(parent ? { parent } : {}), ...extra,
});
const T = (id: string, goal: string) => ({ id, title: id, raw: '', notes: '', priority: 2, minutes: 30, start: null, due: null, status: 'open', created: 1, order: 1, doneAt: null, goal, updatedAt: 1 });

describe('the MCP server', () => {
  settings.goals = [
    G('ground', 'Close the round', null), G('gang', 'Reach out to 20 angels', 'ground'),
    G('gfund', 'Fund North', 'gang', { plan: { links: [{ from: 'tmemo', to: 'tcall' }], waits: [] } }), G('gra', 'Raiser A', 'gang'),
  ];
  rows.push(T('tmemo', 'gfund'), T('tcall', 'gfund'), T('tangid', 'gang'));

  it('offers delete_goal as its own tool, and repeats on create_task and update_task', async () => {
    const call = await connect();
    const list = await call('tools/list', {});
    type Tool = { name: string; inputSchema: { properties: Record<string, Record<string, unknown>> }; annotations?: Record<string, unknown> };
    const tools = (list.result as { tools: Tool[] }).tools;
    const del = tools.find(t => t.name === 'delete_goal')!;
    expect(del.annotations).toMatchObject({ destructiveHint: true, readOnlyHint: false });
    expect(Object.keys(del.inputSchema.properties).sort()).toEqual(['goal', 'with_tasks']);
    for (const name of ['create_task', 'update_task']) {
      const repeat = JSON.stringify(tools.find(t => t.name === name)!.inputSchema.properties.repeat);
      expect(repeat, name).toContain('"time"');
      expect(repeat, name).toContain('"freq"');
    }
    expect(tools).toHaveLength(16);
  });

  it('offers plan_today and get_today, and a planned day’s answer fits the schema it advertises', async () => {
    const { dayIn } = await import('../../mcp/when');
    const today = dayIn(Date.now(), 'Asia/Kolkata');
    settings['day-plans'] = [{ day: today, at: Date.now(), by: 'claude', focus: [{ goal: 'gfund', text: 'Memo out to Fund North', tasks: ['tmemo'] }] }];
    const call = await connect();
    const list = await call('tools/list', {});
    type Tool = { name: string; inputSchema: { properties: Record<string, unknown> }; annotations?: Record<string, unknown> };
    const tools = (list.result as { tools: Tool[] }).tools;
    expect(Object.keys(tools.find(t => t.name === 'plan_today')!.inputSchema.properties).sort()).toEqual(['day', 'focus']);
    expect(tools.find(t => t.name === 'get_today')!.annotations).toMatchObject({ readOnlyHint: true });
    const res = await call('tools/call', { name: 'get_today', arguments: {} });
    const out = res.result as { isError?: boolean; content: { text: string }[]; structuredContent: { planned: boolean; focus: { outcome: string; steps: { id: string }[] }[] } };
    expect(res.error, JSON.stringify(res.error)).toBeUndefined();
    expect(out.isError, out.content?.[0]?.text).toBeFalsy();
    expect(out.structuredContent.planned).toBe(true);
    expect(out.structuredContent.focus[0]).toMatchObject({ outcome: 'Memo out to Fund North', steps: [{ id: 'tmemo' }] });
    delete settings['day-plans'];
  });

  it('offers get_goal a depth, and its answer at any depth fits the schema it advertises', async () => {
    const call = await connect();
    const list = await call('tools/list', {});
    const tool = (list.result as { tools: { name: string; inputSchema: { properties: Record<string, unknown> }; outputSchema: Record<string, unknown> }[] }).tools.find(t => t.name === 'get_goal')!;
    expect(tool.inputSchema.properties.depth).toMatchObject({ type: 'integer', minimum: 1, maximum: 5 });
    expect(JSON.stringify(tool.outputSchema)).toContain('$ref');
    for (const depth of [undefined, 1, 2, 3, 5]) {
      const res = await call('tools/call', { name: 'get_goal', arguments: { goal: 'ground', ...(depth ? { depth } : {}) } });
      const out = res.result as { isError?: boolean; content: { text: string }[]; structuredContent: { flow: { steps: { id: string; flow?: { steps: { id: string; flow?: { arrows: unknown[] } }[] } }[] } } };
      expect(res.error, JSON.stringify(res.error)).toBeUndefined();
      expect(out.isError, out.content?.[0]?.text).toBeFalsy();
      const ang = out.structuredContent.flow.steps.find(s => s.id === 'goal:gang')!;
      if (!depth || depth === 1) expect(ang.flow).toBeUndefined();
      else expect(ang.flow!.steps.map(s => s.id).sort()).toEqual(['goal:gfund', 'goal:gra', 'tangid']);
      if (depth && depth >= 3) expect(ang.flow!.steps.find(s => s.id === 'goal:gfund')!.flow!.arrows).toEqual([{ from: 'tmemo', to: 'tcall' }]);
    }
    // Out of range is refused by the schema, with a message.
    const bad = await call('tools/call', { name: 'get_goal', arguments: { goal: 'ground', depth: 9 } });
    expect(JSON.stringify(bad)).toMatch(/depth/);
  });

  it('offers the WhatsApp tools read-only, and their answers fit the schemas they advertise', async () => {
    const call = await connect();
    const list = await call('tools/list', {});
    type Tool = { name: string; annotations?: Record<string, unknown> };
    const tools = (list.result as { tools: Tool[] }).tools.filter(t => t.name.startsWith('whatsapp_'));
    expect(tools.map(t => t.name).sort()).toEqual(['whatsapp_chat', 'whatsapp_chats', 'whatsapp_rundown']);
    for (const t of tools) expect(t.annotations, t.name).toMatchObject({ readOnlyHint: true });
    for (const [name, args] of [['whatsapp_rundown', {}], ['whatsapp_chats', { waiting: 'you' }], ['whatsapp_chat', { chat: 'rahul' }]] as const) {
      const res = await call('tools/call', { name, arguments: args });
      const out = res.result as { isError?: boolean; content: { text: string }[]; structuredContent: Record<string, unknown> };
      expect(res.error, JSON.stringify(res.error)).toBeUndefined();
      expect(out.isError, `${name}: ${out.content?.[0]?.text}`).toBeFalsy();
    }
    const res = await call('tools/call', { name: 'whatsapp_rundown', arguments: {} });
    const r = (res.result as { structuredContent: { waiting_on_you: { chat: string; excerpts: string[] }[]; promises: unknown[] } }).structuredContent;
    expect(r.waiting_on_you).toEqual([expect.objectContaining({ chat: 'Rahul', excerpts: ['Deck by Friday?'] })]);
    expect(r.promises).toHaveLength(1);
  });
});
