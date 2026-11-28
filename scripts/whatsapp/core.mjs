// The WhatsApp collector's rules (docs/whatsapp.md), with no I/O, so they're unit-tested (core.test.mjs).
//
// L1, metadata: which chat (as a key), what kind, when, which way, what type, how long.
// L2, signals: what a message carries (a question, an ask, a promise, a day, money, a link, urgency, a call, an ok),
//     and the day a date in it points to, worked out here from the words, which are then dropped.
// L3, excerpts: only for chats you list, up to 280 characters of a message that carries a signal.
// Chats and people become keys under a secret that never leaves this computer, so no phone number is ever sent.

import { createHmac } from 'node:crypto';

export const VERSION = '0.1.0';
export const SIGNALS = ['question', 'ask', 'commitment', 'time', 'money', 'link', 'urgent', 'meeting', 'thanks', 'greeting', 'mention'];
/** A message with one of these may carry an excerpt (from a chat listed for excerpts). */
export const EXCERPT_SIGNALS = ['question', 'ask', 'commitment', 'time', 'money', 'urgent', 'meeting', 'mention'];
export const MAX_EXCERPT = 280;
export const BATCH_MESSAGES = 500;
const DAY = 864e5;

/* ---------- config ---------- */

export const DEFAULTS = {
  server: '',
  token: '',
  source: { type: 'bridge', messagesDb: '', contactsDb: '' },
  timeZone: '',
  dateOrder: 'DMY',
  backfillDays: 7,
  retentionDays: 60,
  everySeconds: 15,
  heartbeatMinutes: 5,
  levels: { names: true, signals: true, excerpts: [] },
  chats: { skip: [], only: [], groups: true, broadcasts: false, channels: false },
  automations: {
    reply: { afterHours: 4, maxAgeHours: 48, groups: false, any: false, priority: 'important', label: null, goal: null },
    promise: { undated: false, maxAgeHours: 48, priority: 'important', label: null, goal: null },
    maxOpen: 8,
  },
};

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const clamp = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const list = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) : []);
const PRIORITIES = ['urgent', 'important', 'later'];

/** A config file's contents with every default filled in and every number clamped. */
export function readConfig(raw = {}, env = process.env) {
  const r = isObj(raw) ? raw : {};
  const src = isObj(r.source) ? r.source : {};
  const lv = isObj(r.levels) ? r.levels : {};
  const ch = isObj(r.chats) ? r.chats : {};
  const au = r.automations === null ? null : isObj(r.automations) ? r.automations : DEFAULTS.automations;
  const rule = (v, d, extra) => (v === null || v === false ? null : { ...d, ...(isObj(v) ? v : {}), ...extra(isObj(v) ? v : {}) });
  let zone = typeof r.timeZone === 'string' && r.timeZone ? r.timeZone : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); } catch { zone = 'UTC'; }
  const token = typeof r.token === 'string' && r.token.startsWith('env:') ? env[r.token.slice(4)] || '' : (r.token || env.LIS_WHATSAPP_TOKEN || '');
  return {
    server: String(r.server || env.LIS_WHATSAPP_SERVER || '').replace(/\/+$/, ''),
    token,
    source: {
      type: src.type === 'ndjson' ? 'ndjson' : 'bridge',
      messagesDb: typeof src.messagesDb === 'string' ? src.messagesDb : '',
      contactsDb: typeof src.contactsDb === 'string' ? src.contactsDb : '',
    },
    timeZone: zone,
    dateOrder: r.dateOrder === 'MDY' ? 'MDY' : 'DMY',
    backfillDays: clamp(r.backfillDays, 0, 365, DEFAULTS.backfillDays),
    retentionDays: clamp(r.retentionDays, 7, 365, DEFAULTS.retentionDays),
    everySeconds: clamp(r.everySeconds, 5, 3600, DEFAULTS.everySeconds),
    heartbeatMinutes: clamp(r.heartbeatMinutes, 1, 60, DEFAULTS.heartbeatMinutes),
    levels: { names: lv.names !== false, signals: lv.signals !== false, excerpts: list(lv.excerpts) },
    chats: {
      skip: list(ch.skip), only: list(ch.only),
      groups: ch.groups !== false, broadcasts: ch.broadcasts === true, channels: ch.channels === true,
    },
    automations: au && {
      reply: rule(au.reply, DEFAULTS.automations.reply, v => ({
        afterHours: clamp(v.afterHours, 0.25, 72, 4), maxAgeHours: clamp(v.maxAgeHours, 1, 336, 48),
        priority: PRIORITIES.includes(v.priority) ? v.priority : 'important',
      })),
      promise: rule(au.promise, DEFAULTS.automations.promise, v => ({
        maxAgeHours: clamp(v.maxAgeHours, 1, 336, 48), priority: PRIORITIES.includes(v.priority) ? v.priority : 'important',
      })),
      maxOpen: clamp(au.maxOpen, 1, 30, 8),
    },
  };
}

/** The automations as a batch carries them (lib/whatsapp.ts, readRules). */
export function rulesOf(cfg) {
  const a = cfg.automations;
  if (!a || (!a.reply && !a.promise)) return null;
  return {
    reply: a.reply && {
      after_hours: a.reply.afterHours, max_age_hours: a.reply.maxAgeHours, groups: !!a.reply.groups, any: !!a.reply.any,
      priority: a.reply.priority, label: a.reply.label ?? null, goal: a.reply.goal ?? null,
    },
    promise: a.promise && {
      undated: !!a.promise.undated, max_age_hours: a.promise.maxAgeHours, priority: a.promise.priority,
      label: a.promise.label ?? null, goal: a.promise.goal ?? null,
    },
    max_open: a.maxOpen,
  };
}

/* ---------- chats and keys ---------- */

/** What kind of chat a WhatsApp id is. Status updates are 'status', never sent. */
export function chatKind(jid) {
  const j = String(jid || '').toLowerCase();
  if (j === 'status@broadcast') return 'status';
  if (j.endsWith('@g.us')) return 'group';
  if (j.endsWith('@broadcast')) return 'broadcast';
  if (j.endsWith('@newsletter')) return 'channel';
  return 'dm';
}

/** A stable key for a chat, message or person: an HMAC under this computer's secret, never the id itself. */
export const keyOf = (secret, prefix, value, hex) => `${prefix}_${createHmac('sha256', secret).update(String(value)).digest('hex').slice(0, hex)}`;
export const chatKey = (secret, jid) => keyOf(secret, 'c', `chat:${String(jid).toLowerCase()}`, 16);
export const messageKey = (secret, jid, id) => keyOf(secret, 'm', `msg:${String(jid).toLowerCase()}|${id}`, 20);
export const personKey = (secret, who) => keyOf(secret, 'p', `person:${String(who).toLowerCase().replace(/@.*$/, '')}`, 16);

const digits = s => String(s || '').replace(/\D/g, '');
const PHONE = /^\+?[\d\s()-]{7,}$/;

/**
 * Does a chat match an entry in skip, only or excerpts? An entry is its name (any case), its WhatsApp id, or a phone
 * number in any format ("+91 98765 43210" matches 919876543210@s.whatsapp.net).
 */
export function matches(entries, chat) {
  const name = (chat.name || '').toLowerCase(), jid = String(chat.jid || '').toLowerCase(), user = digits(jid.replace(/@.*$/, ''));
  return entries.some(e => {
    const x = e.toLowerCase();
    if (x === jid || (name && x === name)) return true;
    return PHONE.test(e) && digits(e).length >= 7 && user.endsWith(digits(e).replace(/^0+/, ''));
  });
}

/** A name worth sending: not empty, not just a phone number. */
export const nameOf = n => (typeof n === 'string' && n.trim() && !PHONE.test(n.trim()) ? n.trim().slice(0, 80) : null);

/* ---------- time ---------- */

/** A bridge timestamp (Go's "2006-01-02 15:04:05-07:00", RFC 3339, or epoch s/ms) as epoch ms, or null. */
export function parseTime(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e12 ? Math.round(v * 1000) : Math.round(v);
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (/^\d{9,13}$/.test(s)) return parseTime(Number(s));
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)(\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?/i.exec(s);
  if (!m) return null;
  const zone = m[4] ? (m[4].toUpperCase() === 'Z' ? 'Z' : m[4].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')) : 'Z';
  const ms = Date.parse(`${m[1]}T${m[2]}${(m[3] || '').slice(0, 4)}${zone}`);
  return Number.isFinite(ms) ? ms : null;
}

const dayFormats = new Map();
/** YYYY-MM-DD in `tz`. */
export function dayIn(ms, tz) {
  let f = dayFormats.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }); dayFormats.set(tz, f); }
  return f.format(new Date(ms));
}
export const addDays = (day, n) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const weekday = day => new Date(`${day}T12:00:00Z`).getUTCDay();
const validDay = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/* ---------- signals ---------- */

// Word edges that work for Hindi in Devanagari too, not just ASCII.
const w = alt => new RegExp(`(?<![\\p{L}\\p{N}_'])(?:${alt})(?![\\p{L}\\p{N}_])`, 'iu');
const URL = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_SHORT = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };

// 12/12, 12-12-2026, 12.12.2026, but not "1-2 days" or "2.5 lakh".
const NOT_A_COUNT = '(?!\\s*(?:days?|hours?|hrs?|mins?|minutes?|weeks?|months?|years?|people|persons?|times|k\\b|lakhs?|%))';
const DATE_NUM = new RegExp(`\\b(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?\\b${NOT_A_COUNT}`, 'i');
const DATE_DOTS = /\b(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})\b/;

const RE = {
  // A "?", a message that opens with a question word, or Hinglish that ends with one ("aa rahe ho kya").
  question: [/\?/, /^(?:what|when|where|why|how|who|whom|which|whose|kya|kab|kaise|kaisa|kaisi|kahan|kaha|kyun|kyu|kaun|kitna|kitne|kitni|क्या|कब|कैसे|कहाँ|क्यों|कौन)(?![\p{L}])/iu, /(?<![\p{L}])kya\s*$/iu],
  ask: [
    w("(?:can|could|would|will|wud|cud)\\s+(?:you|u|ya)"), w('please|pls|plz|plss|kindly|pl'),
    w('(?:send|share|forward|call|ping|text|message|msg|remind|tell|update|email|mail|show|give)\\s+(?:me|us)'),
    w('let\\s+(?:me|us)\\s+know|lmk|need\\s+(?:you|u)\\s+to|(?:i|we)\\s+need|do\\s+you\\s+mind|would\\s+you\\s+mind|any\\s+chance|is\\s+it\\s+possible'),
    // An instruction at the start ("Send the deck"), but not a noun ("Call with Fund North at 5").
    /^(?:send|share|check|review|confirm|pay|book|sign|fill|submit|reply|join|forward|update|fix|approve)(?:\s+(?!with\b|from\b)|$)/i,
    w('(?:bhej|kar|bata|dekh|bol|de|call\\s+kar)\\s?(?:do|dena|dijiye|dijiyega|na|lo|lena|dena\\s+na)|batao|bhejo|karo|dekho|bolo|dijiye|dijiyega|bhejiye|batana'),
  ],
  commitment: [
    w("i'll|i\\s+will|i\\s+shall|we'll|we\\s+will|i'?m\\s+going\\s+to|i\\s+am\\s+going\\s+to|gonna"),
    w('will\\s+(?:do|send|share|call|check|update|revert|confirm|get\\s+back|look|ping|text|pay|transfer|fix|review|reply|come|be\\s+there|drop|finish)'),
    w('on\\s+it|consider\\s+it\\s+done|let\\s+me\\s+(?:check|see|get\\s+back|find\\s+out|confirm|look)|get\\s+back\\s+to\\s+you|i\\s+can\\s+do\\s+(?:it|that)'),
    w('(?:kar|bhej|de|dekh|bata|bol|call\\s+kar|kar\\s+de|bhej\\s+de)\\s?(?:dunga|dungi|doonga|doongi|lunga|lungi|deta\\s+(?:hoon|hu|hun)|deti\\s+(?:hoon|hu|hun))'),
    w('(?:karta|karti|bhejta|bhejti|deta|deti|dekhta|dekhti|batata|batati)\\s+(?:hoon|hu|hun|hoo)'),
  ],
  time: [
    w('today|tonight|tomorrow|tmrw|tmr|tomo|yesterday|kal|parso|parson|aaj|eod|eow|eom|weekend|next\\s+(?:week|month)|this\\s+(?:week|month)|afternoon|evening|noon|midnight|subah|shaam|sham|raat|dopahar|baje|day\\s+after'),
    /(?<!good\s)\bmorning\b/i,
    w(DAYS.join('|')),
    w('(?:by|on|this|next|till|until|before|from|coming)\\s+(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)'),
    /\b\d{1,2}(?::\d{2}|\.\d{2})?\s?(?:am|pm)\b/i, /\b(?:[01]?\d|2[0-3]):[0-5]\d\b/, w('at\\s+\\d{1,2}'),
    DATE_NUM, DATE_DOTS, new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MON})\\b`, 'i'),
    new RegExp(`\\b(?:${MON})\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, 'i'),
    w('(?:in|within|after)\\s+\\d+\\s*(?:min|mins|minutes|hr|hrs|hour|hours|day|days|week|weeks)'),
  ],
  money: [
    /[₹$€£]\s?\d/u, /(?<![\p{L}])(?:rs\.?|inr|usd|eur)\s?\d/iu, /\b\d[\d,.]*\s?(?:rs|inr|usd|rupees?|bucks|k|lakh|lakhs|lac|lacs|cr|crore|crores)\b/i,
    w('payment|payments|pay|paid|invoice|invoices|bill|refund|upi|gpay|phonepe|paytm|neft|imps|rtgs|transfer|transferred|salary|fee|fees|amount|price|quote|quotation|budget|emi|loan|reimburse|reimbursement'),
  ],
  urgent: [w('urgent|urgently|asap|emergency|immediately|critical|right\\s+away|jaldi|turant|fatafat'), /!{2,}|🚨|‼️/u],
  meeting: [w('meet|meeting|meetings|call|calls|calling|zoom|gmeet|google\\s+meet|teams|catch\\s?up|sync|standup|stand-up|interview|demo|appointment|webinar|huddle'), /meet\.google\.com|zoom\.us|teams\.microsoft/i],
  greeting: /^(?:hi+|hello|hey+|hola|yo|good\s+(?:morning|afternoon|evening|night)|gm|gn|namaste|namaskar)\b/i,
  thanksWord: w('thanks|thank\\s+you|thank\\s+u|thx|tysm|ty|shukriya|dhanyavaad'),
  ack: /^(?:ok+|okay|okie|k+|sure|done|noted|got\s+it|cool|great|perfect|nice|thanks|thank\s+you|thank\s+u|thx|ty|tysm|welcome|haan|ha+n?|hmm+|theek\s+hai|thik\s+hai|th?ik\s+h|acc?h+a|ji|yes|yep|yup|ya|yeah|no\s+problem|np|sounds\s+good)(?:\s+(?:thanks|thank\s+you|bro|man|sir|ji|da|yaar|dude|so\s+much))*$/i,
};
const any = (re, s) => (Array.isArray(re) ? re.some(r => r.test(s)) : re.test(s));
// A reply that's only a thumbs up, folded hands, a tick or a smile.
const ACK_EMOJI = /^(?:[\u{1F44D}\u{1F64F}\u{2705}\u{1F44C}\u{2764}\u{1F60A}\u{1F642}\u{1F600}\u{1F44F}\u{1F525}\u{1F4AF}\u{1F91D}\u{1F604}\u{1F601}\u{2665}]|\p{Emoji_Modifier}|\u200d|\ufe0f|[\s!.])+$/u;
const PICTO = /\p{Extended_Pictographic}/u;

/** The day the first date in a message points to, read in `tz` from when it was sent; null when there's none. */
export function dueOf(text, at, tz, { dateOrder = 'DMY', promise = false } = {}) {
  const s = text.toLowerCase();
  const today = dayIn(at, tz), dow = weekday(today);
  const hits = [];
  const hit = (re, fn) => { const m = re.exec(s); if (m) { const d = fn(m); if (d) hits.push({ at: m.index, d }); } };
  hit(w('today|tonight|eod|aaj|end\\s+of\\s+(?:the\\s+)?day'), () => today);
  hit(w('day\\s+after\\s+(?:tomorrow|tmrw|tmr)'), () => addDays(today, 2));
  hit(w('tomorrow|tmrw|tmr|tomo'), () => addDays(today, 1));
  // "kal" is yesterday or tomorrow, "parso" the day before or after: only a promise or an ask means the future.
  if (promise) { hit(w('kal'), () => addDays(today, 1)); hit(w('parso|parson'), () => addDays(today, 2)); }
  hit(w('eow|end\\s+of\\s+(?:the\\s+)?week|this\\s+week'), () => addDays(today, Math.max(0, 5 - dow)));
  hit(w('next\\s+week'), () => addDays(today, ((8 - dow) % 7) || 7));
  hit(w('weekend'), () => addDays(today, dow === 0 ? 0 : 6 - dow));
  hit(w('eom|end\\s+of\\s+(?:the\\s+)?month'), () => { const [y, m] = today.split('-').map(Number); return ymd(y, m, new Date(Date.UTC(y, m, 0)).getUTCDate()); });
  hit(new RegExp(`(?<![\\p{L}])(?:(next|coming|this|by|on|till|until|before)\\s+)?(${DAYS.join('|')}|${Object.keys(DAY_SHORT).join('|')})(?![\\p{L}])`, 'iu'), m => {
    const name = m[2].toLowerCase();
    const target = DAYS.includes(name) ? DAYS.indexOf(name) : DAY_SHORT[name];
    // A short day name only counts after a word like "by" or "on": "sat" and "wed" are words too.
    if (!DAYS.includes(name) && !m[1]) return null;
    let n = (target - dow + 7) % 7;
    if (m[1] === 'next' && n === 0) n = 7;
    return addDays(today, n);
  });
  const year = Number(today.slice(0, 4));
  const fix = (d, m, y) => {
    let yy = y == null ? year : y < 100 ? 2000 + y : y;
    if (!validDay(yy, m, d)) return null;
    // A date without a year that's well behind us means next year's.
    if (y == null && Date.parse(`${ymd(yy, m, d)}T00:00:00Z`) < Date.parse(`${today}T00:00:00Z`) - 60 * DAY) yy++;
    return validDay(yy, m, d) ? ymd(yy, m, d) : null;
  };
  const numeric = m => {
    const [a, b] = [Number(m[1]), Number(m[2])];
    const [d, mo] = dateOrder === 'MDY' ? [b, a] : [a, b];
    return fix(d, mo, m[3] ? Number(m[3]) : null);
  };
  hit(DATE_NUM, numeric);
  hit(DATE_DOTS, numeric);
  const monthOf = t => MONTHS.indexOf(t.slice(0, 3).toLowerCase()) + 1;
  hit(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON})\\b(?:,?\\s+(\\d{4}))?`, 'i'), m => fix(Number(m[1]), monthOf(m[2]), m[3] ? Number(m[3]) : null));
  hit(new RegExp(`\\b(${MON})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'i'), m => fix(Number(m[2]), monthOf(m[1]), m[3] ? Number(m[3]) : null));
  hits.sort((a, b) => a.at - b.at);
  return hits[0]?.d ?? null;
}

/**
 * What a message carries, from its words: which of SIGNALS, and the day it points to. The words themselves go no
 * further than this function.
 */
export function signalsOf(text, { at = Date.now(), tz = 'UTC', dateOrder = 'DMY', mentionsMe = false } = {}) {
  const raw = String(text || '').normalize('NFKC').replace(/[‘’ʼ]/g, "'");
  const out = new Set();
  if (mentionsMe) out.add('mention');
  if (!raw.trim()) return { signals: [...out], due: null };
  if (URL.test(raw)) out.add('link');
  URL.lastIndex = 0;
  if (any(RE.meeting[1], raw)) out.add('meeting');
  const s = raw.replace(URL, ' ').replace(/\s+/g, ' ').trim();
  const bare = s.replace(/(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\ufe0f|\u200d|[\s!.,])+$/u, '').trim();
  if (!s) return { signals: [...out].sort(), due: null };
  if (any(RE.question, s)) out.add('question');
  if (any(RE.ask, s)) out.add('ask');
  if (any(RE.commitment, s)) out.add('commitment');
  if (any(RE.time, s)) out.add('time');
  if (any(RE.money, s)) out.add('money');
  if (any(RE.urgent, s)) out.add('urgent');
  if (any(RE.meeting[0], s)) out.add('meeting');
  if (RE.greeting.test(s)) out.add('greeting');
  if (RE.thanksWord.test(s) || RE.ack.test(bare) || (ACK_EMOJI.test(s) && PICTO.test(s))) out.add('thanks');
  const due = out.has('time') ? dueOf(s, at, tz, { dateOrder, promise: out.has('commitment') || out.has('ask') }) : null;
  return { signals: [...out].sort(), due };
}

export const wordsOf = text => (String(text || '').trim() ? String(text).trim().split(/\s+/u).length : 0);
const charsOf = text => [...String(text || '')].length;
const clip = (s, n) => { const t = s.replace(/\s+/g, ' ').trim(); return [...t].length > n ? [...t].slice(0, n - 1).join('').trimEnd() + '…' : t; };

const TYPES = new Set(['text', 'image', 'video', 'audio', 'voice', 'document', 'sticker', 'location', 'contact', 'poll', 'other']);
export const typeOf = (media, text) => {
  const m = String(media || '').toLowerCase();
  if (!m) return text ? 'text' : 'other';
  if (m === 'ptt') return 'voice';
  return TYPES.has(m) ? m : 'other';
};

/**
 * One message from a source, as it goes out: { chat, message }, or null when it's left out (status updates, chats
 * skipped or not in only, groups, broadcasts or channels when off, too old). `m` is
 * { chatJid, chatName, id, at, fromMe, sender, senderName, media, text, mentionsMe }.
 */
export function shape(m, cfg, secret, { since = 0 } = {}) {
  const kind = chatKind(m.chatJid);
  if (kind === 'status' || !m.chatJid || !m.id || !Number.isFinite(m.at) || m.at < since) return null;
  if ((kind === 'group' && !cfg.chats.groups) || (kind === 'broadcast' && !cfg.chats.broadcasts) || (kind === 'channel' && !cfg.chats.channels)) return null;
  const who = { jid: m.chatJid, name: m.chatName };
  if (cfg.chats.only.length && !matches(cfg.chats.only, who)) return null;
  if (matches(cfg.chats.skip, who)) return null;
  const text = typeof m.text === 'string' ? m.text : '';
  const sig = cfg.levels.signals ? signalsOf(text, { at: m.at, tz: cfg.timeZone, dateOrder: cfg.dateOrder, mentionsMe: !!m.mentionsMe }) : { signals: [], due: null };
  const excerpts = matches(cfg.levels.excerpts, who);
  const key = chatKey(secret, m.chatJid);
  return {
    chat: { key, kind, title: cfg.levels.names ? nameOf(m.chatName) : null, excerpts },
    message: {
      chat: key, key: messageKey(secret, m.chatJid, m.id), at: Math.round(m.at), dir: m.fromMe ? 'out' : 'in',
      sender: kind === 'group' && m.sender && !m.fromMe ? personKey(secret, m.sender) : null,
      sender_name: kind === 'group' && cfg.levels.names && !m.fromMe ? nameOf(m.senderName) : null,
      type: typeOf(m.media, text), chars: charsOf(text), words: wordsOf(text),
      signals: sig.signals, due: sig.due,
      excerpt: excerpts && text && sig.signals.some(x => EXCERPT_SIGNALS.includes(x)) ? clip(text, MAX_EXCERPT) : null,
    },
  };
}

/** What the collector says about itself in every batch: no paths, no names. */
export const sourceOf = cfg => ({
  collector: VERSION, source: cfg.source.type === 'ndjson' ? 'ndjson' : 'whatsapp-bridge', tz: cfg.timeZone,
  levels: { names: cfg.levels.names, signals: cfg.levels.signals, excerpts: cfg.levels.excerpts.length },
});

/** Records ({ chat, message }) as batches of up to `size` messages, each with the chats it names. */
export function batchesOf(records, cfg, size = BATCH_MESSAGES) {
  const out = [];
  for (let i = 0; i < Math.max(records.length, 1); i += size) {
    const part = records.slice(i, i + size);
    const chats = new Map(part.map(r => [r.chat.key, r.chat]));
    out.push({ v: 1, source: sourceOf(cfg), chats: [...chats.values()], messages: part.map(r => r.message), rules: rulesOf(cfg), retention_days: cfg.retentionDays });
  }
  return out;
}

/** A line of NDJSON from another bridge (docs/whatsapp.md) in the shape shape() takes, or null. */
export function fromNdjson(line) {
  let o;
  try { o = JSON.parse(line); } catch { return null; }
  if (!isObj(o)) return null;
  const at = parseTime(o.at ?? o.timestamp);
  const chatJid = o.chat ?? o.chat_id ?? o.chatJid;
  if (!chatJid || !(o.id ?? o.message_id) || at == null) return null;
  const kind = o.chat_kind;
  const jid = String(chatJid) + (kind === 'group' && !String(chatJid).includes('@') ? '@g.us' : '');
  return {
    chatJid: jid, chatName: o.chat_name ?? o.chatName ?? null, id: String(o.id ?? o.message_id), at,
    fromMe: !!(o.from_me ?? o.fromMe), sender: o.sender ?? null, senderName: o.sender_name ?? o.senderName ?? null,
    media: o.type && o.type !== 'text' ? o.type : '', text: typeof o.text === 'string' ? o.text : (typeof o.body === 'string' ? o.body : ''),
    mentionsMe: !!(o.mentions_me ?? o.mentionsMe),
  };
}
