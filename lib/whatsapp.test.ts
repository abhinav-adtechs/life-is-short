import { describe, expect, it } from 'vitest';
import {
  planAutomations, promiseId, putRow, readBatch, readRules, replyId, signalWords, waitingOnThem, waitingOnYou,
  type AutomationRules, type AutomationState, type ChatRollup, type WaMessage,
} from './whatsapp';

const NOW = Date.parse('2026-11-28T12:00:00+05:30');
const H = 3600e3;
const TZ = 'Asia/Kolkata';
const C1 = 'c_00000000000000a1';
const msg = (extra: Record<string, unknown> = {}) => ({
  chat: C1, key: 'm_000000000000000000b1', at: NOW - H, dir: 'in', sender: null, sender_name: null, type: 'text',
  chars: 30, words: 6, signals: ['question'], due: null, excerpt: null, ...extra,
});
const batch = (extra: Record<string, unknown> = {}) => ({
  v: 1, source: { collector: '0.1.0', source: 'whatsapp-bridge', tz: TZ, levels: { names: true, signals: true, excerpts: 1 } },
  chats: [{ key: C1, kind: 'dm', title: 'Rahul', excerpts: false }], messages: [msg()], rules: null, retention_days: 60, ...extra,
});

describe('readBatch', () => {
  it('takes a batch as the collector sends it', () => {
    const r = readBatch(batch(), NOW);
    expect(r).toMatchObject({ ok: true, dropped: 0, batch: { chats: [{ key: C1, title: 'Rahul' }], messages: [{ key: 'm_000000000000000000b1', signals: ['question'] }] } });
  });
  it('refuses what isn’t a batch, and says why', () => {
    expect(readBatch(null)).toEqual({ ok: false, error: expect.stringMatching(/JSON object/) });
    expect(readBatch(batch({ v: 2 }))).toEqual({ ok: false, error: expect.stringMatching(/version/) });
    expect(readBatch(batch({ chats: [{ key: '+919876543210', kind: 'dm' }] }))).toEqual({ ok: false, error: expect.stringMatching(/c_ and 16 hex/) });
    expect(readBatch(batch({ messages: Array(1001).fill(msg()) }))).toEqual({ ok: false, error: expect.stringMatching(/1000 messages/) });
  });
  it('drops a bad message and counts it, without holding up the rest', () => {
    const r = readBatch(batch({ messages: [msg(), msg({ key: 'nope' }), msg({ chat: 'c_ffffffffffffffff' }), msg({ at: NOW + 3 * 864e5 }), msg({ dir: 'sideways' })] }), NOW);
    expect(r.ok && r.batch.messages.length).toBe(1);
    expect(r.ok && r.dropped).toBe(4);
  });
  it('keeps only known signals, real days and short words, and no words from a chat not listed for them', () => {
    const r = readBatch(batch({ messages: [msg({ signals: ['ask', 'gossip', 'ask'], due: '2026-02-30', excerpt: 'Hi', sender: '919876543210' })] }), NOW);
    expect(r.ok && r.batch.messages[0]).toMatchObject({ signals: ['ask'], due: null, excerpt: null, sender: null });
    const listed = readBatch(batch({ chats: [{ key: C1, kind: 'dm', title: 'Rahul', excerpts: true }], messages: [msg({ excerpt: 'x'.repeat(400), due: '2026-12-04' })] }), NOW);
    expect(listed.ok && listed.batch.messages[0].excerpt).toHaveLength(280);
    expect(listed.ok && listed.batch.messages[0].due).toBe('2026-12-04');
  });
  it('clamps the retention and the rules', () => {
    const r = readBatch(batch({ retention_days: 5000, rules: { reply: { after_hours: 0, priority: 'whenever', label: 'Work ok?' }, max_open: 99 } }), NOW);
    expect(r.ok && r.batch.retention_days).toBe(365);
    expect(r.ok && r.batch.rules).toEqual({
      reply: { after_hours: 0.25, max_age_hours: 48, groups: false, any: false, priority: 'important', label: null, goal: null },
      promise: null, max_open: 30,
    });
  });
});

describe('readRules', () => {
  it('is off without a reply or a promise rule', () => {
    expect(readRules(null)).toBeNull();
    expect(readRules({ max_open: 3 })).toBeNull();
    expect(readRules({ promise: {} })).toMatchObject({ reply: null, promise: { undated: false, priority: 'important' }, max_open: 8 });
  });
});

const chat = (extra: Partial<ChatRollup> = {}): ChatRollup => ({
  key: C1, kind: 'dm', title: 'Rahul', excerpts: false, last_at: NOW - 5 * H, last_dir: 'in', last_in_at: NOW - 5 * H, last_out_at: NOW - 30 * H,
  messages_in: 3, messages_out: 1, questions: 1, unanswered: 2, unanswered_acks: 0, unanswered_since: NOW - 6 * H, unanswered_due: null,
  unanswered_signals: ['question'], unanswered_from: [], unanswered_excerpts: [], last_out_signals: [], last_out_excerpt: null, ...extra,
});

describe('who is waiting on whom', () => {
  it('a one-to-one chat whose last word is theirs waits on you, unless it’s only an ok or thanks', () => {
    expect(waitingOnYou(chat())).toBe(true);
    expect(waitingOnYou(chat({ unanswered: 1, unanswered_acks: 1, unanswered_signals: ['thanks'] }))).toBe(false);
    expect(waitingOnYou(chat({ last_dir: 'out', unanswered: 0, unanswered_since: null }))).toBe(false);
  });
  it('asking: only when it wants something', () => {
    expect(waitingOnYou(chat({ unanswered_signals: [] }), { asking: true })).toBe(false);
    expect(waitingOnYou(chat({ unanswered_signals: ['link', 'money'] }), { asking: true })).toBe(true);
  });
  it('groups only when they mention you and groups are on; broadcasts and channels never', () => {
    expect(waitingOnYou(chat({ kind: 'group', unanswered_signals: ['question'] }), { groups: true })).toBe(false);
    expect(waitingOnYou(chat({ kind: 'group', unanswered_signals: ['mention'] }), { groups: true })).toBe(true);
    expect(waitingOnYou(chat({ kind: 'group', unanswered_signals: ['mention'] }))).toBe(false);
    expect(waitingOnYou(chat({ kind: 'channel' }), { groups: true })).toBe(false);
  });
  it('you wait on them when your last message asked something', () => {
    expect(waitingOnThem(chat({ last_dir: 'out', last_out_at: NOW - H, last_out_signals: ['question'] }))).toBe(true);
    expect(waitingOnThem(chat({ last_dir: 'out', last_out_at: NOW - H, last_out_signals: ['thanks'] }))).toBe(false);
  });
});

describe('signalWords', () => {
  it('says the ones worth saying, most pressing first', () => {
    expect(signalWords(['question', 'urgent', 'thanks'])).toBe('something urgent and a question');
    expect(signalWords(['time', 'ask', 'money'])).toBe('a request, a day or time and money');
    expect(signalWords(['greeting'])).toBe('');
  });
});

const RULES: AutomationRules = {
  reply: { after_hours: 4, max_age_hours: 48, groups: false, any: false, priority: 'important', label: null, goal: null },
  promise: { undated: false, max_age_hours: 48, priority: 'important', label: 'work', goal: null },
  max_open: 8,
};
const promise = (extra: Partial<WaMessage> = {}): WaMessage => ({
  chat: 'c_00000000000000a2', title: 'Priya', kind: 'dm', key: 'm_000000000000000000c1', at: NOW - 2 * H, dir: 'out', sender: null,
  type: 'text', chars: 40, words: 8, signals: ['commitment', 'time'], due: '2026-11-29', excerpt: null, ...extra,
});
const state = (extra: Partial<AutomationState> = {}): AutomationState => ({ chats: [chat()], promises: [], tasks: [], made: [], ...extra });

describe('planAutomations', () => {
  it('makes "Reply to …" once someone has waited long enough, about something that wants an answer', () => {
    const p = planAutomations(state({ chats: [chat({ unanswered_due: '2026-11-30', unanswered_excerpts: ['Deck by Monday?'] })] }), RULES, NOW, TZ);
    expect(p.close).toEqual([]);
    expect(p.make).toHaveLength(1);
    const t = p.make[0];
    expect(t).toMatchObject({ id: replyId(C1, NOW - 6 * H), title: 'Reply to Rahul', priority: 2, minutes: 15, start: null, due: '2026-11-30', status: 'open' });
    expect(t.id).toMatch(/^wa-r-[0-9a-f]{16}-[0-9a-z]+$/);
    expect(t.notes).toContain('Rahul has been waiting on you since Sat 28 Nov, 06:00: 2 messages, with a question, for Mon 30 Nov.');
    expect(t.notes).toContain('“Deck by Monday?”');
    expect(t.notes).toContain('ticks itself off when you reply');
    expect(putRow(t)).toMatchObject({ id: t.id, sort_order: NOW, updated_at: NOW });
  });
  it('waits for after_hours, skips loops older than max_age_hours, and needs an ask unless any', () => {
    expect(planAutomations(state({ chats: [chat({ unanswered_since: NOW - 2 * H })] }), RULES, NOW, TZ).make).toEqual([]);
    expect(planAutomations(state({ chats: [chat({ unanswered_since: NOW - 72 * H })] }), RULES, NOW, TZ).make).toEqual([]);
    expect(planAutomations(state({ chats: [chat({ unanswered_signals: [] })] }), RULES, NOW, TZ).make).toEqual([]);
    expect(planAutomations(state({ chats: [chat({ unanswered_signals: [] })] }), { ...RULES, reply: { ...RULES.reply!, any: true } }, NOW, TZ).make).toHaveLength(1);
  });
  it('makes urgent ones urgent, and never makes one twice, even after you deleted it', () => {
    expect(planAutomations(state({ chats: [chat({ unanswered_signals: ['urgent'] })] }), RULES, NOW, TZ).make[0].priority).toBe(1);
    const id = replyId(C1, NOW - 6 * H);
    expect(planAutomations(state({ tasks: [{ id, status: 'open', title: 'x' }], made: [{ id, made_at: NOW, closed_at: null }] }), RULES, NOW, TZ).make).toEqual([]);
    expect(planAutomations(state({ made: [{ id, made_at: NOW, closed_at: null }] }), RULES, NOW, TZ).make).toEqual([]);
  });
  it('ticks a reply task off once you’ve replied, and only once', () => {
    const id = replyId(C1, NOW - 6 * H);
    const replied = chat({ last_dir: 'out', last_out_at: NOW - H, unanswered: 0, unanswered_since: null });
    expect(planAutomations(state({ chats: [replied], tasks: [{ id, status: 'open', title: 'x' }], made: [{ id, made_at: NOW - 2 * H, closed_at: null }] }), RULES, NOW, TZ))
      .toEqual({ make: [], close: [id] });
    expect(planAutomations(state({ chats: [replied], tasks: [{ id, status: 'open', title: 'x' }], made: [{ id, made_at: NOW - 2 * H, closed_at: NOW - H }] }), RULES, NOW, TZ).close).toEqual([]);
    // Still waiting: stays open.
    expect(planAutomations(state({ tasks: [{ id, status: 'open', title: 'x' }], made: [{ id, made_at: NOW - 2 * H, closed_at: null }] }), RULES, NOW, TZ).close).toEqual([]);
  });
  it('makes "Promised …" for a promise with a day; without one only with undated', () => {
    const p = planAutomations(state({ chats: [], promises: [promise({ excerpt: 'I’ll send the deck tomorrow' })] }), RULES, NOW, TZ);
    expect(p.make).toEqual([expect.objectContaining({ id: promiseId('m_000000000000000000c1'), title: 'Promised Priya: I’ll send the deck tomorrow', due: '2026-11-29', label: 'work' })]);
    expect(p.make[0].notes).toContain('You told Priya on WhatsApp on Sat 28 Nov, 10:00 that you’d do something, for Sun 29 Nov.');
    expect(planAutomations(state({ chats: [], promises: [promise({ due: null })] }), RULES, NOW, TZ).make).toEqual([]);
    expect(planAutomations(state({ chats: [], promises: [promise({ due: null })] }), { ...RULES, promise: { ...RULES.promise!, undated: true } }, NOW, TZ).make[0].title)
      .toBe('Do what you promised Priya');
    expect(planAutomations(state({ chats: [], promises: [promise({ at: NOW - 60 * H })] }), RULES, NOW, TZ).make).toEqual([]);
  });
  it('keeps at most max_open of their tasks open, urgent first', () => {
    const chats = [chat({ key: 'c_00000000000000b1', title: 'A' }), chat({ key: 'c_00000000000000b2', title: 'B', unanswered_signals: ['urgent'] }), chat({ key: 'c_00000000000000b3', title: 'C' })];
    const p = planAutomations(state({ chats, tasks: [{ id: 'wa-p-00000000000000000099', status: 'open', title: 'x' }] }), { ...RULES, max_open: 3 }, NOW, TZ);
    expect(p.make.map(t => t.title)).toEqual(['Reply to B', 'Reply to A']);
  });
  it('does nothing with no rules', () => {
    expect(planAutomations(state(), null, NOW, TZ)).toEqual({ make: [], close: [] });
  });
});
