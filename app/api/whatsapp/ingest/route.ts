import { ingestEndpoint } from '@/lib/server/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** The WhatsApp collector's batches (scripts/whatsapp, docs/whatsapp.md). Its own key, never a session or a cookie. */
export const POST = (req: Request) => ingestEndpoint(req);
