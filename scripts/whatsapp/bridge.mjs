// Reading the WhatsApp bridge's own database, read-only: the Go bridge of the open-source whatsapp-mcp server
// (whatsapp-bridge/store/messages.db, with chats and messages tables), and its whatsmeow store (store/whatsapp.db)
// for contact names. This never writes to either, and never talks to WhatsApp.

import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { nameOf as realName, parseTime } from './core.mjs';

export const expand = p => (p && p.startsWith('~') ? join(homedir(), p.slice(1)) : p);

/** Where the bridge's messages.db usually is, given a path to it, its folder, or the whatsapp-mcp checkout. */
export function findMessagesDb(hint) {
  const tries = [];
  if (hint) {
    const h = resolve(expand(hint));
    tries.push(h, join(h, 'messages.db'), join(h, 'store', 'messages.db'), join(h, 'whatsapp-bridge', 'store', 'messages.db'));
  }
  for (const base of ['whatsapp-mcp', 'code/whatsapp-mcp', 'Code/whatsapp-mcp', 'projects/whatsapp-mcp', 'Projects/whatsapp-mcp', 'dev/whatsapp-mcp', 'src/whatsapp-mcp', 'Developer/whatsapp-mcp', 'Documents/whatsapp-mcp']) {
    tries.push(join(homedir(), base, 'whatsapp-bridge', 'store', 'messages.db'));
  }
  tries.push(resolve('whatsapp-bridge/store/messages.db'), resolve('store/messages.db'));
  return tries.find(p => { try { return statSync(p).isFile(); } catch { return false; } }) ?? null;
}

/** node:sqlite, without its "experimental" warning on every run. Needs Node 22.13 or newer. */
export async function loadSqlite() {
  const emit = process.emitWarning;
  process.emitWarning = (w, ...rest) => (String(w).includes('SQLite') ? undefined : emit.call(process, w, ...rest));
  try {
    return (await import('node:sqlite')).DatabaseSync;
  } catch {
    throw new Error(`Reading the bridge's database needs Node.js 22.13 or newer (this is ${process.version}). Or use the ndjson source (docs/whatsapp.md).`);
  } finally {
    process.emitWarning = emit;
  }
}

const columns = (db, table) => new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(r => r.name));

/**
 * Open the bridge's database. read(after, limit) returns the messages added after that rowid, oldest first, in the
 * shape core.shape() takes, and the last rowid read; stats() counts what's there.
 */
export async function openBridge({ messagesDb, contactsDb }, DatabaseSync) {
  DatabaseSync ??= await loadSqlite();
  const path = messagesDb ? resolve(expand(messagesDb)) : findMessagesDb();
  if (!path || !existsSync(path)) throw new Error(`Couldn't find the bridge's messages.db${messagesDb ? ` at ${messagesDb}` : ''}. Set source.messagesDb in the config.`);
  const db = new DatabaseSync(path, { readOnly: true });
  db.exec('PRAGMA busy_timeout = 5000');
  const m = columns(db, 'messages'), c = columns(db, 'chats');
  for (const need of ['id', 'chat_jid', 'sender', 'content', 'timestamp', 'is_from_me']) {
    if (!m.has(need)) { db.close(); throw new Error(`${path} doesn't look like the WhatsApp bridge's messages.db (no messages.${need}). Use the ndjson source for other bridges.`); }
  }
  const media = m.has('media_type') ? 'm.media_type' : "''";
  const chatName = c.has('name') ? 'c.name' : 'NULL';
  const page = db.prepare(`SELECT m.rowid AS rid, m.id, m.chat_jid, m.sender, m.content, m.timestamp, m.is_from_me, ${media} AS media_type, ${chatName} AS chat_name
    FROM messages m LEFT JOIN chats c ON c.jid = m.chat_jid WHERE m.rowid > ? ORDER BY m.rowid LIMIT ?`);

  // Contact names from whatsmeow's store, when it's there, by phone number and by the newer "lid" ids.
  const names = new Map();
  const cpath = contactsDb ? resolve(expand(contactsDb)) : path.replace(/messages\.db$/, 'whatsapp.db');
  if (cpath && existsSync(cpath)) {
    try {
      const cdb = new DatabaseSync(cpath, { readOnly: true });
      cdb.exec('PRAGMA busy_timeout = 5000');
      const has = t => !!cdb.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(t);
      if (has('whatsmeow_contacts')) {
        for (const r of cdb.prepare('SELECT their_jid, first_name, full_name, push_name, business_name FROM whatsmeow_contacts').all()) {
          const n = r.full_name || r.first_name || r.push_name || r.business_name;
          if (n) names.set(String(r.their_jid).toLowerCase(), n);
        }
      }
      if (has('whatsmeow_lid_map')) {
        for (const r of cdb.prepare('SELECT lid, pn FROM whatsmeow_lid_map').all()) {
          const n = names.get(`${r.pn}@s.whatsapp.net`.toLowerCase());
          if (n) names.set(`${r.lid}@lid`.toLowerCase(), n);
        }
      }
      cdb.close();
    } catch { /* names are a nicety: carry on without them */ }
  }
  const nameOf = who => {
    if (!who) return null;
    const w = String(who).toLowerCase();
    return names.get(w) ?? names.get(`${w}@s.whatsapp.net`) ?? names.get(`${w}@lid`) ?? null;
  };

  return {
    path,
    read(after = 0, limit = 1000) {
      const rows = page.all(after, limit);
      return {
        last: rows.length ? Number(rows[rows.length - 1].rid) : after,
        messages: rows.map(r => ({
          chatJid: r.chat_jid, chatName: realName(r.chat_name) ?? nameOf(r.chat_jid), id: r.id, at: parseTime(r.timestamp) ?? NaN,
          fromMe: !!r.is_from_me, sender: r.sender, senderName: nameOf(r.sender), media: r.media_type || '',
          text: typeof r.content === 'string' ? r.content : '', mentionsMe: false,
        })),
      };
    },
    stats() {
      const n = db.prepare('SELECT count(*) AS n, max(rowid) AS last FROM messages').get();
      const kinds = db.prepare(`SELECT CASE WHEN jid LIKE '%@g.us' THEN 'group' WHEN jid = 'status@broadcast' THEN 'status' WHEN jid LIKE '%@broadcast' THEN 'broadcast'
        WHEN jid LIKE '%@newsletter' THEN 'channel' ELSE 'dm' END AS kind, count(*) AS n FROM chats GROUP BY 1`).all();
      const newest = db.prepare('SELECT timestamp FROM messages ORDER BY rowid DESC LIMIT 1').get();
      return { messages: Number(n.n), last: Number(n.last ?? 0), chats: Object.fromEntries(kinds.map(k => [k.kind, Number(k.n)])), names: names.size, newest: newest ? parseTime(newest.timestamp) : null };
    },
    close() { db.close(); },
  };
}
