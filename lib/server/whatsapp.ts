import 'server-only';
import { zoneOr } from '../mcp/when';
import { MAX_BODY, planAutomations, putRow, readBatch, type AutomationState } from '../whatsapp';
import { mcpConfigured } from './mcp/config';
import { mcpRpc } from './mcp/db';
import { sha256hex } from './mcp/oauth';

/*
 * POST /api/whatsapp/ingest: where the collector on your computer (scripts/whatsapp) sends its batches. Its key
 * (Authorization: Bearer wa_…) and this server's MCP_SERVER_KEY together open the WhatsApp functions in
 * supabase/migrations/0013; neither alone does. After storing a batch, the automations it asks for run here: they make
 * "Reply to …" and "Promised …" tasks and tick off the replies you've made (lib/whatsapp.ts, planAutomations).
 */

const BEARER = /^Bearer\s+(wa_[A-Za-z0-9_-]{32,200})$/;
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

interface Stored { stored: number; chats: number; skipped: number; pruned: number }

export async function ingestEndpoint(req: Request, now = Date.now()): Promise<Response> {
  if (!mcpConfigured()) {
    return json({ error: 'not_configured', message: 'This server isn’t set up for WhatsApp: it needs Supabase and MCP_SERVER_KEY (docs/setup.md).' }, 503);
  }
  const token = BEARER.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!token) return json({ error: 'unauthorized', message: 'Send the collector’s key: Authorization: Bearer wa_…' }, 401);
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return json({ error: 'too_large', message: 'A batch is at most 1 MB.' }, 413);
  const text = await req.text();
  if (text.length > MAX_BODY) return json({ error: 'too_large', message: 'A batch is at most 1 MB.' }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: 'bad_request', message: 'The body isn’t JSON.' }, 400); }
  const read = readBatch(body, now);
  if (!read.ok) return json({ error: 'bad_request', message: read.error }, 400);
  const { batch } = read;
  const t = sha256hex(token);
  try {
    const stored = await mcpRpc<Stored>('wa_ingest', { p_token_sha256: t, p_batch: batch });
    const tasks = { made: [] as string[], closed: [] as string[] };
    if (batch.rules) {
      const state = await mcpRpc<AutomationState>('wa_state', { p_token_sha256: t });
      const plan = planAutomations(state, batch.rules, now, zoneOr(batch.source.tz));
      if (plan.make.length || plan.close.length) {
        await mcpRpc('wa_put', { p_token_sha256: t, p_rows: plan.make.map(putRow), p_closed: plan.close });
        tasks.made = plan.make.map(x => x.id);
        tasks.closed = plan.close;
      }
    }
    return json({ ok: true, ...stored, skipped: stored.skipped + read.dropped, tasks });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/invalid token/.test(msg)) {
      return json({ error: 'unauthorized', message: 'This key isn’t the one the database knows. Run the SQL that `collect.mjs init` printed (docs/whatsapp.md).' }, 401);
    }
    if (/wrong server key/.test(msg)) return json({ error: 'not_configured', message: 'MCP_SERVER_KEY here doesn’t match the database (docs/setup.md).' }, 503);
    if (/could not find the function|does not exist/i.test(msg)) {
      return json({ error: 'not_configured', message: 'Run supabase/migrations/0013_whatsapp.sql on this database first (docs/whatsapp.md).' }, 503);
    }
    console.error('whatsapp ingest failed:', msg);
    return json({ error: 'server_error', message: 'Couldn’t store the batch just now; the collector will try again.' }, 500);
  }
}
