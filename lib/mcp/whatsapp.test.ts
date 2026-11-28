import { describe, expect, it } from 'vitest';
import type { Task } from '../model';
import type { TaskRepo } from '../repo/types';
import { replyId, type ChatRollup, type WaMessage, type WaStatus } from '../whatsapp';
import { NOT_CONNECTED, waChat, waChats, waRundown, type WaCtx, type WaReader } from './whatsapp';

const NOW = Date.parse('2026-11-28T12:00:00+05:30');
const H = 3600e3;
const TZ = 'Asia/Kolkata';

const chat = (n: number, extra: Partial<ChatRollup> = {}): ChatRollup => ({
  key: `c_${n.toString(16).padStart(16, '0')}`, kind: 'dm', title: `Chat ${n}`, excerpts: false, last_at: NOW - n * H, last_dir: 'in',
  last_in_at: NOW - n * H, last_out_at: NOW - 48 * H, messages_in: 2, messages_out: 0, questions: 0, unanswered: 1, unanswered_acks: 0,
  unanswered_since: NOW - n * H, unanswered_due: null, unanswered_signals: [], unanswered_from: [], unanswered_excerpts: [],
  last_out_signals: [], last_out_excerpt: null, ...extra,
});
const message = (extra: Partial<WaMessage> = {}): WaMessage => ({
  chat: chat(1).key, title: 'Chat 1', kind: 'dm', key: 'm_000000000000000000a1', at: NOW - H, dir: 'in', sender: null, type: 'text',
  chars: 20, words: 4, signals: [], due: null, excerpt: null, ...extra,
});
const STATUS: WaStatus = {
  connected: true, last_seen_at: NOW - 60000, source: { collector: '0.1.0', levels: { names: true, signals: true, excerpts: 1 } } as WaStatus['source'],
  rules: { reply: { after_hours: 4, max_age_hours: 48, groups: false, any: false, priority: 'important', label: null, goal: null }, promise: null, max_open: 8 },
  retention_days: 60, chats: 4, messages: 40, oldest_at: NOW - 7 * 864e5, newest_at: NOW - H,
};

function ctx(chats: ChatRollup[], messages: WaMessage[], o: { status?: WaStatus; tasks?: Partial<Task>[] } = {}) {
  const calls: Parameters<WaReader['messages']>[0][] = [];
  const wa: WaReader = {
    status: async () => o.status ?? STATUS,
    chats: async q => (q.chats ? chats.filter(x => q.chats!.includes(x.key)) : chats).slice(0, q.limit ?? 300),
    messages: async q => {
      calls.push(q);
      return messages.filter(m => m.at >= q.since && (!q.chat || m.chat === q.chat) && (!q.dir || m.dir === q.dir)
        && (!q.signals || m.signals.some(s => q.signals!.includes(s))));
    },
  };
  const repo = { list: async () => (o.tasks ?? []) as Task[] } as unknown as TaskRepo;
  const c: WaCtx = { wa, repo, tz: TZ, now: () => NOW };
  return { c, calls };
}

describe('whatsapp_rundown', () => {
  it('puts urgent and asking waits first, then the longest, and links a task an automation made', async () => {
    const chats = [
      chat(1), chat(2, { unanswered_signals: ['question'], unanswered_excerpts: ['Free at 5?'] }), chat(3, { unanswered_signals: ['urgent'] }),
      chat(5, { kind: 'group', unanswered_signals: ['question'] }), chat(6, { kind: 'group', unanswered_signals: ['mention'], unanswered_from: ['Priya'] }),
      chat(7, { last_dir: 'out', last_out_at: NOW - 7 * H, unanswered: 0, unanswered_since: null, last_out_signals: ['question'] }),
      chat(8, { unanswered: 1, unanswered_acks: 1, unanswered_signals: ['thanks'] }),
    ];
    const task = replyId(chats[1].key, chats[1].unanswered_since!);
    const { c } = ctx(chats, [], { tasks: [{ id: task, status: 'open' }] });
    const r = await waRundown(c, {});
    expect(r.waiting_on_you.map(x => x.chat)).toEqual(['Chat 3', 'Chat 6', 'Chat 2', 'Chat 1']);
    expect(r.waiting_on_you[2]).toMatchObject({ about: 'a question', excerpts: ['Free at 5?'], task, since: '2026-11-28T10:00:00+05:30' });
    expect(r.waiting_on_you[1]).toMatchObject({ kind: 'group', from: ['Priya'], about: 'a mention of you' });
    expect(r.waiting_on_them).toEqual([expect.objectContaining({ chat: 'Chat 7', about: 'a question' })]);
    expect(r.totals).toMatchObject({ waiting_on_you: 4, waiting_on_them: 1, chats_active: 7, messages_in: 14 });
    expect(r.status).toMatchObject({ stale: false, kept_days: 60, automations: { reply: '"Reply to …" after 4 h', promise: 'off' } });
  });
  it('lists promises and what’s coming up in the next week', async () => {
    const messages = [
      message({ key: 'm_000000000000000000b1', dir: 'out', signals: ['commitment', 'time'], due: '2026-11-29', excerpt: 'Will send tmrw' }),
      message({ key: 'm_000000000000000000b2', signals: ['time', 'meeting'], due: '2026-12-02', at: NOW - 5 * 864e5 }),
      message({ key: 'm_000000000000000000b3', signals: ['time'], due: '2026-11-20' }),
      message({ key: 'm_000000000000000000b4', signals: ['time'], due: '2026-12-25' }),
    ];
    const { c } = ctx([chat(1)], messages, { tasks: [{ id: 'wa-p-000000000000000000b1', status: 'open' }] });
    const r = await waRundown(c, { days: 1 });
    expect(r.promises).toEqual([{ chat: 'Chat 1', chat_id: chat(1).key, at: '2026-11-28T11:00:00+05:30', due: '2026-11-29', excerpt: 'Will send tmrw', task: 'wa-p-000000000000000000b1' }]);
    expect(r.coming_up.map(x => x.day)).toEqual(['2026-11-29', '2026-12-02']);
    expect(r.coming_up[1]).toMatchObject({ from: 'them', about: 'a day or time and a call or meeting' });
  });
  it('says how to connect when nothing is set up', async () => {
    const { c } = ctx([], [], { status: { ...STATUS, connected: false } });
    await expect(waRundown(c, {})).rejects.toThrow(NOT_CONNECTED);
  });
  it('calls the data stale after half an hour without a sync', async () => {
    const { c } = ctx([], [], { status: { ...STATUS, last_seen_at: NOW - 3 * H } });
    expect((await waRundown(c, {})).status.stale).toBe(true);
  });
});

describe('whatsapp_chats', () => {
  it('filters by name, kind and who’s waiting, and pages', async () => {
    const chats = [chat(1, { title: 'Rahul Sharma' }), chat(2, { title: 'Rahul K', kind: 'group' }), chat(3, { title: 'Priya', last_dir: 'out', unanswered: 0, unanswered_since: null, last_out_at: NOW - 3 * H, last_out_signals: ['ask'] })];
    const { c } = ctx(chats, []);
    expect((await waChats(c, { query: 'rahul' })).chats.map(x => x.name)).toEqual(['Rahul Sharma', 'Rahul K']);
    expect((await waChats(c, { query: 'rahul', kind: 'dm' })).chats.map(x => x.name)).toEqual(['Rahul Sharma']);
    expect((await waChats(c, { waiting: 'them' })).chats.map(x => x.name)).toEqual(['Priya']);
    expect((await waChats(c, { waiting: 'you' })).chats.map(x => x.name)).toEqual(['Rahul Sharma']);
    const page = await waChats(c, { limit: 2 });
    expect(page).toMatchObject({ total: 3, next_cursor: '2' });
    expect((await waChats(c, { limit: 2, cursor: page.next_cursor! })).chats.map(x => x.name)).toEqual(['Priya']);
  });
});

describe('whatsapp_chat', () => {
  it('finds a chat by name or id and lists its messages, newest first', async () => {
    const messages = [message({ key: 'm_000000000000000000c1', signals: ['question'] }), message({ key: 'm_000000000000000000c2', dir: 'out', at: NOW - 2 * H })];
    const { c, calls } = ctx([chat(1), chat(2, { title: 'Chat 12' })], messages);
    const r = await waChat(c, { chat: 'chat 1' });
    expect(r.chat).toMatchObject({ id: chat(1).key, name: 'Chat 1', last_from: 'them' });
    expect(r.messages.map(m => [m.id, m.from])).toEqual([['m_000000000000000000c1', 'them'], ['m_000000000000000000c2', 'you']]);
    await waChat(c, { chat: chat(1).key, signals: ['question'] });
    expect(calls.at(-1)).toMatchObject({ chat: chat(1).key, signals: ['question'] });
  });
  it('asks which one when a name matches more than one, and says when none does', async () => {
    const { c } = ctx([chat(1, { title: 'Team Alpha' }), chat(2, { title: 'Team Beta' })], []);
    await expect(waChat(c, { chat: 'team' })).rejects.toThrow(/More than one chat matches "team": Team Alpha \(c_0+1\), Team Beta/);
    await expect(waChat(c, { chat: 'nobody' })).rejects.toThrow(/No WhatsApp chat called "nobody"/);
  });
});
