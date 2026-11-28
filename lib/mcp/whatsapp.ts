import type { TaskRepo } from '../repo/types';
import {
  ASKING, chatName, promiseId, replyId, signalWords, waitingOnThem, waitingOnYou,
  type ChatKind, type ChatRollup, type Signal, type WaMessage, type WaStatus,
} from '../whatsapp';
import { TaskError } from './tools';
import { dayIn, isoIn } from './when';

/*
 * What Claude's WhatsApp tools do (lib/server/mcp/server.ts): read-only, over what the collector sent
 * (supabase/migrations/0013, through public.mcp_wa_*). It's metadata and signals, never messages, except the short
 * excerpts from chats the user listed for them. Turning any of it into tasks is create_task's job, after asking.
 */

/** The WhatsApp side of a connection: lib/server/mcp/db.ts in the server, a stand-in in tests. */
export interface WaReader {
  status(): Promise<WaStatus>;
  chats(o: { since: number; chats?: string[] | null; limit?: number }): Promise<ChatRollup[]>;
  messages(o: { since: number; chat?: string | null; signals?: Signal[] | null; dir?: 'in' | 'out' | null; limit?: number }): Promise<WaMessage[]>;
}

export interface WaCtx { wa: WaReader; repo: TaskRepo; tz: string; now?: () => number }

const DAY = 864e5;
const clock = (c: WaCtx) => (c.now ?? Date.now)();
const iso = (ms: number | null, tz: string) => (ms == null ? null : isoIn(ms, tz));
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

export const NOT_CONNECTED = 'WhatsApp isn’t connected to Life is short yet. On the computer that runs the WhatsApp bridge, run '
  + '`node scripts/whatsapp/collect.mjs init` from a copy of the app and follow docs/whatsapp.md; then this shows who’s waiting on the user.';

/* ---------- shapes ---------- */

export interface WaitingView {
  since: string;
  messages: number;
  about: string;
  signals: Signal[];
  due: string | null;
  from: string[];
  excerpts: string[];
  task: string | null;
}

export interface ChatView {
  id: string;
  name: string | null;
  kind: ChatKind;
  last_message: string;
  last_from: 'them' | 'you';
  messages_in: number;
  messages_out: number;
  questions: number;
  waiting_on_you: WaitingView | null;
  waiting_on_them: { since: string; about: string; excerpt: string | null } | null;
  excerpts: boolean;
}

export interface MessageView {
  id: string;
  chat_id: string;
  chat: string;
  at: string;
  from: 'them' | 'you';
  sender: string | null;
  type: string;
  chars: number;
  words: number;
  signals: Signal[];
  due: string | null;
  excerpt: string | null;
}

/** The open task an automation made for this chat's wait, if there is one. */
function replyTaskOf(c: ChatRollup, open: Set<string>): string | null {
  if (c.unanswered_since != null && open.has(replyId(c.key, c.unanswered_since))) return replyId(c.key, c.unanswered_since);
  const prefix = `wa-r-${c.key.slice(2)}-`;
  return [...open].find(id => id.startsWith(prefix)) ?? null;
}

export function chatView(c: ChatRollup, tz: string, open: Set<string> = new Set()): ChatView {
  const you = waitingOnYou(c, { groups: true });
  return {
    id: c.key, name: c.title, kind: c.kind, last_message: isoIn(c.last_at, tz), last_from: c.last_dir === 'in' ? 'them' : 'you',
    messages_in: c.messages_in, messages_out: c.messages_out, questions: c.questions,
    waiting_on_you: you ? {
      since: isoIn(c.unanswered_since!, tz), messages: c.unanswered - c.unanswered_acks,
      about: signalWords(c.unanswered_signals) || 'nothing in particular', signals: c.unanswered_signals,
      due: c.unanswered_due, from: c.unanswered_from, excerpts: c.unanswered_excerpts, task: replyTaskOf(c, open),
    } : null,
    waiting_on_them: waitingOnThem(c) ? { since: isoIn(c.last_out_at!, tz), about: signalWords(c.last_out_signals), excerpt: c.last_out_excerpt } : null,
    excerpts: c.excerpts,
  };
}

export const messageView = (m: WaMessage, tz: string): MessageView => ({
  id: m.key, chat_id: m.chat, chat: chatName(m), at: isoIn(m.at, tz), from: m.dir === 'in' ? 'them' : 'you', sender: m.sender,
  type: m.type, chars: m.chars, words: m.words, signals: m.signals, due: m.due, excerpt: m.excerpt,
});

function statusView(s: WaStatus, now: number, tz: string) {
  const r = s.rules;
  return {
    last_sync: iso(s.last_seen_at, tz),
    stale: s.last_seen_at == null || now - s.last_seen_at > 30 * 60000,
    chats: s.chats, messages: s.messages, kept_days: s.retention_days, oldest: iso(s.oldest_at, tz),
    levels: {
      names: s.source?.levels?.names !== false, signals: s.source?.levels?.signals !== false, excerpt_chats: s.source?.levels?.excerpts ?? 0,
    },
    automations: {
      reply: r?.reply ? `"Reply to …" after ${r.reply.after_hours} h${r.reply.groups ? ', groups that mention you too' : ''}` : 'off',
      promise: r?.promise ? (r.promise.undated ? 'every promise' : 'promises with a day') : 'off',
      max_open: r?.max_open ?? 0,
    },
  };
}

async function connected(c: WaCtx): Promise<WaStatus> {
  const s = await c.wa.status();
  if (!s.connected) throw new TaskError(NOT_CONNECTED, 'not_found');
  return s;
}

async function openWaTasks(c: WaCtx): Promise<Set<string>> {
  return new Set((await c.repo.list()).filter(t => t.id.startsWith('wa-') && t.status === 'open').map(t => t.id));
}

/* ---------- whatsapp_rundown ---------- */

const urgency = (c: ChatRollup) => (c.unanswered_signals.includes('urgent') ? 0 : c.unanswered_signals.some(s => ASKING.includes(s)) ? 1 : 2);

/**
 * The day on WhatsApp in one answer: who's waiting on the user (urgent and asking first, then longest), who they're
 * waiting on, what they promised, what's coming up in the next week, the busiest chats, and how fresh it all is.
 */
export async function waRundown(c: WaCtx, a: { days?: number }) {
  const now = clock(c), days = a.days ?? 1, since = now - days * DAY;
  const status = await connected(c);
  const [chats, said, timed, open] = await Promise.all([
    c.wa.chats({ since, limit: 300 }),
    c.wa.messages({ since: now - Math.max(days, 3) * DAY, signals: ['commitment'], dir: 'out', limit: 100 }),
    c.wa.messages({ since: now - 14 * DAY, signals: ['time'], limit: 300 }),
    openWaTasks(c),
  ]);
  const today = dayIn(now, c.tz), week = addDays(today, 7);
  const you = chats.filter(x => waitingOnYou(x, { groups: true }))
    .sort((x, y) => urgency(x) - urgency(y) || x.unanswered_since! - y.unanswered_since!);
  const them = chats.filter(waitingOnThem).sort((x, y) => x.last_out_at! - y.last_out_at!);
  const active = chats.filter(x => x.messages_in + x.messages_out > 0);
  return {
    status: statusView(status, now, c.tz),
    window: { since: isoIn(since, c.tz), until: isoIn(now, c.tz), days },
    today,
    waiting_on_you: you.slice(0, 25).map(x => ({ chat: chatName(x), chat_id: x.key, kind: x.kind, ...chatView(x, c.tz, open).waiting_on_you! })),
    waiting_on_them: them.slice(0, 15).map(x => ({ chat: chatName(x), chat_id: x.key, kind: x.kind, ...chatView(x, c.tz, open).waiting_on_them! })),
    promises: said.filter(m => m.signals.includes('commitment')).slice(0, 20).map(m => ({
      chat: chatName(m), chat_id: m.chat, at: isoIn(m.at, c.tz), due: m.due, excerpt: m.excerpt, task: open.has(promiseId(m.key)) ? promiseId(m.key) : null,
    })),
    coming_up: timed.filter(m => m.due && m.due >= today && m.due <= week)
      .sort((x, y) => x.due!.localeCompare(y.due!) || x.at - y.at).slice(0, 20)
      .map(m => ({ day: m.due!, chat: chatName(m), chat_id: m.chat, from: m.dir === 'in' ? 'them' : 'you', at: isoIn(m.at, c.tz), about: signalWords(m.signals), excerpt: m.excerpt })),
    busiest: [...active].sort((x, y) => y.messages_in + y.messages_out - (x.messages_in + x.messages_out)).slice(0, 8)
      .map(x => ({ chat: chatName(x), chat_id: x.key, kind: x.kind, messages_in: x.messages_in, messages_out: x.messages_out, questions: x.questions })),
    totals: {
      messages_in: active.reduce((n, x) => n + x.messages_in, 0), messages_out: active.reduce((n, x) => n + x.messages_out, 0),
      chats_active: active.length, waiting_on_you: you.length, waiting_on_them: them.length,
    },
    timezone: c.tz,
  };
}

/* ---------- whatsapp_chats ---------- */

/** Chats, most recent first, filtered by name, kind and who's waiting on whom. Paginated. */
export async function waChats(c: WaCtx, a: { query?: string; kind?: ChatKind; waiting?: 'you' | 'them'; days?: number; limit?: number; cursor?: string }) {
  const now = clock(c), days = a.days ?? 7;
  await connected(c);
  const [all, open] = await Promise.all([c.wa.chats({ since: now - days * DAY, limit: 300 }), openWaTasks(c)]);
  const words = (a.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const hits = all.filter(x => (!a.kind || x.kind === a.kind)
    && (!words.length || words.every(w => (x.title ?? '').toLowerCase().includes(w)))
    && (a.waiting !== 'you' || waitingOnYou(x, { groups: true }))
    && (a.waiting !== 'them' || waitingOnThem(x))
    && (a.query || a.waiting || x.last_at >= now - days * DAY));
  const limit = a.limit ?? 25, from = Math.max(0, Number.parseInt(a.cursor ?? '0', 10) || 0);
  return {
    chats: hits.slice(from, from + limit).map(x => chatView(x, c.tz, open)),
    total: hits.length,
    next_cursor: from + limit < hits.length ? String(from + limit) : null,
    timezone: c.tz,
  };
}

/* ---------- whatsapp_chat ---------- */

const CHAT_ID = /^c_[0-9a-f]{16}$/;

/** One chat by id or name: its state and its messages' metadata, newest first. */
export async function waChat(c: WaCtx, a: { chat: string; days?: number; limit?: number; signals?: Signal[] }) {
  const now = clock(c), days = a.days ?? 7;
  await connected(c);
  let id = a.chat.trim();
  if (!CHAT_ID.test(id)) {
    const all = await c.wa.chats({ since: now - 365 * DAY, limit: 300 });
    const q = id.toLowerCase();
    const exact = all.filter(x => (x.title ?? '').toLowerCase() === q);
    const near = exact.length ? exact : all.filter(x => (x.title ?? '').toLowerCase().includes(q));
    if (!near.length) throw new TaskError(`No WhatsApp chat called "${a.chat}" with a message in the time kept. whatsapp_chats lists them.`, 'not_found');
    if (near.length > 1) {
      throw new TaskError(`More than one chat matches "${a.chat}": ${near.slice(0, 6).map(x => `${chatName(x)} (${x.key})`).join(', ')}. Pass one id.`, 'invalid');
    }
    id = near[0].key;
  }
  const [rollup] = await c.wa.chats({ since: now - days * DAY, chats: [id], limit: 1 });
  if (!rollup) throw new TaskError(`No WhatsApp chat ${id} in the time kept.`, 'not_found');
  const [messages, open] = await Promise.all([
    c.wa.messages({ since: now - days * DAY, chat: id, signals: a.signals?.length ? a.signals : null, limit: a.limit ?? 50 }),
    openWaTasks(c),
  ]);
  return { chat: chatView(rollup, c.tz, open), messages: messages.map(m => messageView(m, c.tz)), timezone: c.tz };
}
