import type { Priority, Task } from './model';

/*
 * WhatsApp, as metadata (docs/whatsapp.md). A collector on your own computer (scripts/whatsapp) reads the WhatsApp
 * bridge running there and sends batches to /api/whatsapp/ingest: for each message, L1 (which chat, when, which way,
 * what kind, how long) and L2 (the signals it carries, worked out there, the words dropped), and only for chats you
 * list, L3 (a short excerpt of a message with a signal). supabase/migrations/0013 keeps it; this module reads a batch,
 * works out each chat's state, plans the two automations and says it all in words. Pure, so it's tested here.
 */

/** What a message carries, worked out on your computer from its words (scripts/whatsapp/core.mjs). */
export const SIGNALS = ['question', 'ask', 'commitment', 'time', 'money', 'link', 'urgent', 'meeting', 'thanks', 'greeting', 'mention'] as const;
export type Signal = (typeof SIGNALS)[number];
export const CHAT_KINDS = ['dm', 'group', 'broadcast', 'channel'] as const;
export type ChatKind = (typeof CHAT_KINDS)[number];
export const MESSAGE_TYPES = ['text', 'image', 'video', 'audio', 'voice', 'document', 'sticker', 'location', 'contact', 'poll', 'other'] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

/** Signals that want something from whoever reads the message; a reply task needs one of these (unless reply.any). */
export const ASKING: readonly Signal[] = ['question', 'ask', 'urgent', 'mention', 'time', 'money', 'meeting'];

export const MAX_CHATS = 500;
export const MAX_MESSAGES = 1000;
export const MAX_EXCERPT = 280;
export const MAX_BODY = 1_048_576;

/* ---------- a batch from the collector ---------- */

export interface BatchChat { key: string; kind: ChatKind; title: string | null; excerpts: boolean }

export interface BatchMessage {
  chat: string;
  key: string;
  /** Epoch ms. */
  at: number;
  dir: 'in' | 'out';
  sender: string | null;
  sender_name: string | null;
  type: MessageType;
  chars: number;
  words: number;
  signals: Signal[];
  /** YYYY-MM-DD a date in it points to, in the collector's time zone. */
  due: string | null;
  excerpt: string | null;
}

export type PriorityName = 'urgent' | 'important' | 'later';
const PRIORITY_NAMES: readonly PriorityName[] = ['urgent', 'important', 'later'];

/** The automations, as the collector's config asks for them. null turns one off. */
export interface AutomationRules {
  /** "Reply to …": someone has waited on you this long, about something that wants an answer. Ticked off when you reply. */
  reply: {
    after_hours: number;
    /** Loops older than this when first seen (a first sync's backlog) get no task. */
    max_age_hours: number;
    /** Groups too, when the message mentions you (only sources that know mentions can tell). */
    groups: boolean;
    /** Any unanswered message, not only one with a question, an ask, a date, money or urgency. */
    any: boolean;
    priority: PriorityName;
    label: string | null;
    goal: string | null;
  } | null;
  /** "Promised …": you said you'd do something, with a day for it (or without, with undated). */
  promise: {
    undated: boolean;
    max_age_hours: number;
    priority: PriorityName;
    label: string | null;
    goal: string | null;
  } | null;
  /** At most this many of their tasks open at once. */
  max_open: number;
}

export interface BatchSource { collector: string; source: string; tz: string; levels: { names: boolean; signals: boolean; excerpts: number } }

export interface Batch {
  v: 1;
  source: BatchSource;
  chats: BatchChat[];
  messages: BatchMessage[];
  rules: AutomationRules | null;
  retention_days: number;
}

const CHAT_KEY = /^c_[0-9a-f]{16}$/;
const MSG_KEY = /^m_[0-9a-f]{20}$/;
const PERSON_KEY = /^p_[0-9a-f]{16}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[a-z0-9_-]{1,40}$/i;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  return s ? (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s) : null;
};
const int = (v: unknown, min: number, max: number, dflt: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : dflt;
const num = (v: unknown, min: number, max: number, dflt: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : dflt;
const oneOf = <T extends string>(list: readonly T[], v: unknown, dflt: T): T => (list.includes(v as T) ? (v as T) : dflt);
const validDay = (s: unknown): s is string => {
  if (typeof s !== 'string' || !DAY.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const ref = (v: unknown) => (typeof v === 'string' && ID.test(v) ? v : null);

/** The automations from a batch, every value clamped to what makes sense. Missing or null: off. */
export function readRules(v: unknown): AutomationRules | null {
  if (!isObj(v)) return null;
  const r = isObj(v.reply) ? v.reply : null, p = isObj(v.promise) ? v.promise : null;
  if (!r && !p) return null;
  return {
    reply: r && {
      after_hours: num(r.after_hours, 0.25, 72, 4), max_age_hours: num(r.max_age_hours, 1, 336, 48),
      groups: r.groups === true, any: r.any === true, priority: oneOf(PRIORITY_NAMES, r.priority, 'important'), label: ref(r.label), goal: ref(r.goal),
    },
    promise: p && {
      undated: p.undated === true, max_age_hours: num(p.max_age_hours, 1, 336, 48),
      priority: oneOf(PRIORITY_NAMES, p.priority, 'important'), label: ref(p.label), goal: ref(p.goal),
    },
    max_open: int(v.max_open, 1, 30, 8),
  };
}
function readMessage(v: unknown, chats: Set<string>, now: number): BatchMessage | null {
  if (!isObj(v)) return null;
  if (typeof v.chat !== 'string' || !chats.has(v.chat) || typeof v.key !== 'string' || !MSG_KEY.test(v.key)) return null;
  if (typeof v.at !== 'number' || !Number.isFinite(v.at) || v.at < 946684800000 || v.at > now + 864e5) return null;
  if (v.dir !== 'in' && v.dir !== 'out') return null;
  const signals = Array.isArray(v.signals) ? [...new Set(v.signals.filter((s): s is Signal => SIGNALS.includes(s as Signal)))].sort() : [];
  return {
    chat: v.chat, key: v.key, at: Math.round(v.at), dir: v.dir,
    sender: typeof v.sender === 'string' && PERSON_KEY.test(v.sender) ? v.sender : null,
    sender_name: str(v.sender_name, 80),
    type: oneOf(MESSAGE_TYPES, v.type, 'other'),
    chars: int(v.chars, 0, 100000, 0), words: int(v.words, 0, 20000, 0),
    signals, due: validDay(v.due) ? v.due : null,
    excerpt: str(v.excerpt, MAX_EXCERPT),
  };
}

export type ReadBatch = { ok: true; batch: Batch; dropped: number } | { ok: false; error: string };

/**
 * A batch as the collector sends it, checked. Its shape must be right; a message that isn't (a key that isn't one, a
 * chat it doesn't name, a time in the future) is dropped and counted, so one bad message never holds up the rest.
 */
export function readBatch(body: unknown, now = Date.now()): ReadBatch {
  if (!isObj(body)) return { ok: false, error: 'Expected a JSON object.' };
  if (body.v !== 1) return { ok: false, error: 'Unknown batch version: this server reads v 1. Update the collector or the app.' };
  if (!Array.isArray(body.chats) || !Array.isArray(body.messages)) return { ok: false, error: 'Expected chats and messages, as lists.' };
  if (body.chats.length > MAX_CHATS || body.messages.length > MAX_MESSAGES) return { ok: false, error: `At most ${MAX_CHATS} chats and ${MAX_MESSAGES} messages in a batch.` };
  const chats = new Map<string, BatchChat>();
  for (const c of body.chats) {
    if (!isObj(c) || typeof c.key !== 'string' || !CHAT_KEY.test(c.key)) return { ok: false, error: 'A chat’s key must be c_ and 16 hex characters (the collector makes them).' };
    chats.set(c.key, { key: c.key, kind: oneOf(CHAT_KINDS, c.kind, 'dm'), title: str(c.title, 80), excerpts: c.excerpts === true });
  }
  const known = new Set(chats.keys());
  const messages: BatchMessage[] = [];
  for (const m of body.messages) {
    const x = readMessage(m, known, now);
    if (!x) continue;
    // A chat that isn't listed for excerpts sends no words, whatever the message says.
    if (!chats.get(x.chat)!.excerpts) x.excerpt = null;
    messages.push(x);
  }
  const s = isObj(body.source) ? body.source : {};
  const lv = isObj(s.levels) ? s.levels : {};
  return {
    ok: true,
    dropped: body.messages.length - messages.length,
    batch: {
      v: 1,
      source: {
        collector: str(s.collector, 20) ?? 'unknown', source: str(s.source, 40) ?? 'unknown', tz: str(s.tz, 60) ?? 'UTC',
        levels: { names: lv.names !== false, signals: lv.signals !== false, excerpts: int(lv.excerpts, 0, 1000, 0) },
      },
      chats: [...chats.values()],
      messages,
      rules: readRules(body.rules),
      retention_days: int(body.retention_days, 7, 365, 60),
    },
  };
}

/* ---------- each chat's state (supabase/migrations/0013, private.wa_rollup) ---------- */

export interface ChatRollup {
  key: string;
  kind: ChatKind;
  title: string | null;
  excerpts: boolean;
  last_at: number;
  last_dir: 'in' | 'out';
  last_in_at: number | null;
  last_out_at: number | null;
  /** Since the window asked for. */
  messages_in: number;
  messages_out: number;
  questions: number;
  /** What came in since your last message here. */
  unanswered: number;
  /** Of those, the ones that are only "ok", "thanks" or "hi". */
  unanswered_acks: number;
  unanswered_since: number | null;
  unanswered_due: string | null;
  unanswered_signals: Signal[];
  unanswered_from: string[];
  unanswered_excerpts: string[];
  last_out_signals: Signal[];
  last_out_excerpt: string | null;
}

/** A message as private.wa_find returns it. */
export interface WaMessage {
  chat: string;
  title: string | null;
  kind: ChatKind;
  key: string;
  at: number;
  dir: 'in' | 'out';
  sender: string | null;
  type: MessageType;
  chars: number;
  words: number;
  signals: Signal[];
  due: string | null;
  excerpt: string | null;
}

export interface WaStatus {
  connected: boolean;
  last_seen_at: number | null;
  source: Partial<BatchSource>;
  rules: AutomationRules | null;
  retention_days: number;
  chats: number;
  messages: number;
  oldest_at: number | null;
  newest_at: number | null;
}

const has = (list: readonly string[], any: readonly string[]) => any.some(s => list.includes(s));

/**
 * You owe this chat a reply: the last word is theirs, it's more than "ok" or "thanks", and it's a one-to-one chat, or a
 * group that mentions you (with groups on). Broadcast lists and channels never wait on you. With asking, it also has to
 * want something: a question, an ask, a date, money, a call, urgency or a mention.
 */
export function waitingOnYou(c: ChatRollup, o: { groups?: boolean; asking?: boolean } = {}): boolean {
  if (c.last_dir !== 'in' || !c.unanswered || c.unanswered_since == null) return false;
  if (c.unanswered - c.unanswered_acks <= 0) return false;
  if (c.kind === 'broadcast' || c.kind === 'channel') return false;
  if (c.kind === 'group' && !(o.groups && c.unanswered_signals.includes('mention'))) return false;
  return !o.asking || has(c.unanswered_signals, ASKING);
}

/** You asked something and the last word is still yours. */
export const waitingOnThem = (c: ChatRollup) =>
  c.last_dir === 'out' && c.last_out_at != null && (c.kind === 'dm' || c.kind === 'group') && has(c.last_out_signals, ['question', 'ask']);

/* ---------- words ---------- */

const formats = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string, opts: Intl.DateTimeFormatOptions) {
  const k = tz + JSON.stringify(opts);
  let f = formats.get(k);
  if (!f) { f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts }); formats.set(k, f); }
  return f;
}
/** "Thu 28 Nov, 10:42" in your time zone. */
export const whenIn = (ms: number, tz: string) =>
  fmt(tz, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)).replace(' at ', ', ');
/** "Fri 29 Nov" for a YYYY-MM-DD. */
export const dayWords = (day: string) => fmt('UTC', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${day}T12:00:00Z`));

const SIGNAL_WORDS: Record<Signal, string> = {
  question: 'a question', ask: 'a request', commitment: 'a promise', time: 'a day or time', money: 'money', link: 'a link',
  urgent: 'something urgent', meeting: 'a call or meeting', thanks: 'thanks', greeting: 'a hello', mention: 'a mention of you',
};
const SIGNAL_ORDER: Signal[] = ['urgent', 'mention', 'ask', 'question', 'time', 'meeting', 'money', 'commitment', 'link'];

/** "a question, a request and a day or time": what's worth saying about a set of signals. */
export function signalWords(signals: readonly Signal[]): string {
  const w = SIGNAL_ORDER.filter(s => signals.includes(s)).map(s => SIGNAL_WORDS[s]);
  return w.length <= 1 ? (w[0] ?? '') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`;
}

export const chatName = (c: { title: string | null; kind: ChatKind }) => c.title || (c.kind === 'group' ? 'a WhatsApp group' : 'someone on WhatsApp');

/* ---------- the automations ---------- */

export interface AutomationState {
  chats: ChatRollup[];
  promises: WaMessage[];
  /** Their tasks: ids starting "wa-". */
  tasks: { id: string; status: 'open' | 'done'; title: string }[];
  made: { id: string; made_at: number; closed_at: number | null }[];
}

export interface AutomationPlan {
  /** New tasks, in the planner's shape (lib/model.ts). */
  make: Task[];
  /** Their open tasks to tick off: you replied. */
  close: string[];
}

const PRI: Record<PriorityName, Priority> = { urgent: 1, important: 2, later: 3 };
export const replyId = (chat: string, since: number) => `wa-r-${chat.slice(2)}-${since.toString(36)}`;
export const promiseId = (msg: string) => `wa-p-${msg.slice(2)}`;
const REPLY_ID = /^wa-r-([0-9a-f]{16})-([0-9a-z]+)$/;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const quote = (s: string) => `“${s}”`;

/** The task for a chat that has waited on you too long. */
export function replyTask(c: ChatRollup, r: NonNullable<AutomationRules['reply']>, now: number, tz: string): Task {
  const since = c.unanswered_since!;
  const n = c.unanswered - c.unanswered_acks;
  const what = signalWords(c.unanswered_signals);
  const who = chatName(c);
  const from = c.kind === 'group' && c.unanswered_from.length ? ` (${c.unanswered_from.slice(0, 3).join(', ')})` : '';
  const notes = [
    `On WhatsApp, ${who}${from} has been waiting on you since ${whenIn(since, tz)}: ${n} message${n === 1 ? '' : 's'}`
      + `${what ? `, with ${what}` : ''}${c.unanswered_due ? `, for ${dayWords(c.unanswered_due)}` : ''}.`,
    ...c.unanswered_excerpts.map(quote),
    'Made by the WhatsApp automation: it ticks itself off when you reply there.',
  ].join('\n');
  return {
    id: replyId(c.key, since), title: clip(`Reply to ${who}`, 160), raw: '', notes,
    priority: c.unanswered_signals.includes('urgent') ? 1 : PRI[r.priority], minutes: 15, start: null,
    due: c.unanswered_due, status: 'open', created: now, order: now, doneAt: null, externalId: null,
    label: r.label, goal: r.goal, updatedAt: now,
  };
}

/** The task for something you said you'd do. */
export function promiseTask(m: WaMessage, p: NonNullable<AutomationRules['promise']>, now: number, tz: string): Task {
  const who = chatName(m);
  const notes = [
    `You told ${who} on WhatsApp on ${whenIn(m.at, tz)} that you’d do something${m.due ? `, for ${dayWords(m.due)}` : ''}.`,
    ...(m.excerpt ? [quote(m.excerpt)] : []),
    'Made by the WhatsApp automation. Tick it off when it’s done.',
  ].join('\n');
  return {
    id: promiseId(m.key), title: clip(m.excerpt ? `Promised ${who}: ${m.excerpt}` : `Do what you promised ${who}`, 160), raw: '', notes,
    priority: PRI[p.priority], minutes: 30, start: null, due: m.due, status: 'open', created: now, order: now, doneAt: null,
    externalId: null, label: p.label, goal: p.goal, updatedAt: now,
  };
}

/**
 * What the automations do now. Reply: a chat that has waited on you for after_hours, about something that wants an
 * answer, gets a "Reply to …" task, once per wait (one you deleted isn't made again); a wait that started more than
 * max_age_hours ago when it's first seen gets none, so a first sync doesn't flood the planner. Once you reply, its open
 * task is ticked off, once. Promise: a message of yours with a promise and a day (or any promise, with undated) in the
 * last max_age_hours gets a task due that day. At most max_open of their tasks are open at once: urgent and oldest first.
 */
export function planAutomations(s: AutomationState, rules: AutomationRules | null, now: number, tz: string): AutomationPlan {
  const plan: AutomationPlan = { make: [], close: [] };
  if (!rules) return plan;
  const made = new Map(s.made.map(m => [m.id, m]));
  const exists = new Set(s.tasks.map(t => t.id));
  const chats = new Map(s.chats.map(c => [c.key, c]));

  for (const t of s.tasks) {
    const m = REPLY_ID.exec(t.id);
    if (!m || t.status !== 'open' || made.get(t.id)?.closed_at != null) continue;
    const c = chats.get(`c_${m[1]}`), since = parseInt(m[2], 36);
    if (c?.last_out_at != null && c.last_out_at > since) plan.close.push(t.id);
  }

  let open = s.tasks.filter(t => t.status === 'open' && !plan.close.includes(t.id)).length;
  const fresh = (id: string) => !made.has(id) && !exists.has(id);
  const candidates: { task: Task; rank: [number, number] }[] = [];
  if (rules.reply) {
    for (const c of s.chats) {
      if (!waitingOnYou(c, { groups: rules.reply.groups, asking: !rules.reply.any })) continue;
      const age = now - c.unanswered_since!;
      if (age < rules.reply.after_hours * 3600e3 || age > rules.reply.max_age_hours * 3600e3) continue;
      if (!fresh(replyId(c.key, c.unanswered_since!))) continue;
      candidates.push({ task: replyTask(c, rules.reply, now, tz), rank: [c.unanswered_signals.includes('urgent') ? 0 : 1, c.unanswered_since!] });
    }
  }
  if (rules.promise) {
    for (const m of s.promises) {
      if (m.dir !== 'out' || !m.signals.includes('commitment') || (!m.due && !rules.promise.undated)) continue;
      if (now - m.at > rules.promise.max_age_hours * 3600e3 || !fresh(promiseId(m.key))) continue;
      candidates.push({ task: promiseTask(m, rules.promise, now, tz), rank: [1, m.due ? Date.parse(`${m.due}T00:00:00Z`) : m.at] });
    }
  }
  candidates.sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1]);
  for (const c of candidates) {
    if (open >= rules.max_open || plan.make.length >= 50) break;
    plan.make.push(c.task);
    open++;
  }
  return plan;
}

/** A task as public.wa_put takes it. */
export const putRow = (t: Task) => ({
  id: t.id, title: t.title, notes: t.notes, priority: t.priority, minutes: t.minutes, due: t.due, created: t.created,
  sort_order: t.order, label: t.label ?? null, goal: t.goal ?? null, updated_at: t.updatedAt ?? t.created,
});
