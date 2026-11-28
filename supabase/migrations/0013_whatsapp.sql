-- WhatsApp, as metadata. A collector on your own computer (scripts/whatsapp) reads the WhatsApp bridge you run there,
-- works out what each message is (L1: which chat, when, which way, what kind, how long) and what it carries (L2: a
-- question, an ask, a promise, a date, money, a link…) on that computer, drops the words, and sends this app the
-- rest. Claude reads it through the connector (0009), read-only, and two automations turn it into tasks: "Reply to …"
-- when someone has waited on you too long, ticked off when you reply, and "what you promised" when you say you'll do
-- something by a day. Builds on 0009 (private.mcp_key_ok, private.mcp_grant) and 0010 (tasks.goal). Run it after 0012,
-- on the primary and on the backup: the weekly check compares the connector functions (mcp_wa_* among them).
--
-- How it's locked down, in the same shape as connectors:
--   * The collector has its own key (wa_…), made on your computer by `collect.mjs init`. Only its sha256 is kept here
--     (private.set_whatsapp_key_hash, run once in the SQL editor). The collector's functions also want MCP_SERVER_KEY,
--     the app server's secret, so the collector's key alone, the server key alone or the anon key gets nothing.
--   * The collector's key writes chats and messages' metadata, and tasks whose id starts with "wa-" (the automations').
--     It never reads or changes any other task, and only changes the status of its own once they're made: what you
--     edit stays edited, and what you delete stays deleted.
--   * Chats and people arrive as keys (an HMAC under a secret that never leaves your computer), never phone numbers.
--     Words arrive only from chats you list for excerpts: at most 280 characters of a message that carries a signal.
--   * Everything is kept for retention_days (60 by default, 7 to 365), then deleted at the next sync.
--   * private.forget_whatsapp() deletes all of it and the collector's key.

do $$ begin
  if to_regprocedure('private.mcp_grant(text, text)') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'goal') then
    raise exception 'Run supabase/migrations/0009 to 0012 first: 0013 builds on them.';
  end if;
end $$;

-- The collector's key, one per account, and what it last said about itself.
create table if not exists private.wa_keys (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  key_sha256     text not null unique check (key_sha256 ~ '^[0-9a-f]{64}$'),
  created_at     timestamptz not null default now(),
  last_seen_at   timestamptz,
  -- Its version, the source it reads, its time zone and which levels it sends. No paths, no names.
  source         jsonb not null default '{}'::jsonb,
  -- The automations it asked for (lib/whatsapp.ts, AutomationRules).
  rules          jsonb,
  retention_days integer not null default 60 check (retention_days between 7 and 365)
);

create table if not exists private.wa_chats (
  user_id    uuid not null references auth.users (id) on delete cascade,
  chat_key   text not null check (chat_key ~ '^c_[0-9a-f]{16}$'),
  kind       text not null check (kind in ('dm', 'group', 'broadcast', 'channel')),
  -- The chat's name, or null when the collector is set to send no names.
  title      text check (char_length(title) <= 80),
  -- You listed it for excerpts. Words from any other chat are dropped here too.
  excerpts   boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, chat_key)
);

create table if not exists private.wa_messages (
  user_id     uuid not null,
  chat_key    text not null,
  msg_key     text not null check (msg_key ~ '^m_[0-9a-f]{20}$'),
  at          timestamptz not null,
  dir         text not null check (dir in ('in', 'out')),
  sender_key  text check (sender_key ~ '^p_[0-9a-f]{16}$'),
  sender_name text check (char_length(sender_name) <= 80),
  type        text not null check (type in ('text', 'image', 'video', 'audio', 'voice', 'document', 'sticker', 'location', 'contact', 'poll', 'other')),
  chars       integer not null default 0 check (chars between 0 and 100000),
  words       integer not null default 0 check (words between 0 and 20000),
  signals     text[] not null default '{}' check (signals <@ array['question', 'ask', 'commitment', 'time', 'money', 'link', 'urgent', 'meeting', 'thanks', 'greeting', 'mention']::text[]),
  -- The day a date in it points to (tomorrow, Friday, 12 Dec), worked out on your computer in your time zone.
  due         date,
  excerpt     text check (char_length(excerpt) <= 280),
  received_at timestamptz not null default now(),
  primary key (user_id, chat_key, msg_key),
  foreign key (user_id, chat_key) references private.wa_chats (user_id, chat_key) on delete cascade
);
create index if not exists wa_messages_at on private.wa_messages (user_id, at desc);
create index if not exists wa_messages_chat_at on private.wa_messages (user_id, chat_key, at desc);

-- Every task the automations made, so one you deleted is never made again, and one is only ticked off once.
create table if not exists private.wa_made (
  user_id   uuid not null references auth.users (id) on delete cascade,
  task_id   text not null check (task_id ~ '^wa-[a-z0-9-]{4,60}$'),
  made_at   timestamptz not null default now(),
  closed_at timestamptz,
  primary key (user_id, task_id)
);

revoke all on private.wa_keys, private.wa_chats, private.wa_messages, private.wa_made from public, anon, authenticated;

/* ---------- helpers ---------- */

-- Whose collector this is. Raises for anything else, so no caller can mistake it for "nothing yet".
create or replace function private.wa_user(p_key text, p_token_sha256 text)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  uid uuid;
begin
  if not private.mcp_key_ok(p_key) then raise exception 'wa: wrong server key' using errcode = '28000'; end if;
  select k.user_id into uid from private.wa_keys k where k.key_sha256 = lower(coalesce(p_token_sha256, ''));
  if uid is null then raise exception 'wa: invalid token' using errcode = '28000'; end if;
  return uid;
end;
$$;

-- Each chat's state: its last message, what came in since your last reply (the "unanswered" loop), and counts since
-- p_since. Chats with a message since p_since or in the last 14 days, whichever is longer (or the ones asked for),
-- newest first.
create or replace function private.wa_rollup(uid uuid, p_since timestamptz, p_chats text[], p_limit integer)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.j order by x.last_at desc), '[]'::jsonb)
  from (
    select last.at as last_at, jsonb_build_object(
      'key', c.chat_key, 'kind', c.kind, 'title', c.title, 'excerpts', c.excerpts,
      'last_at', private.ms(last.at), 'last_dir', last.dir,
      'last_in_at', private.ms(li.at), 'last_out_at', private.ms(lo.at),
      'messages_in', w.n_in, 'messages_out', w.n_out, 'questions', w.n_q,
      'unanswered', u.n, 'unanswered_acks', u.acks, 'unanswered_since', private.ms(u.since), 'unanswered_due', u.due,
      'unanswered_signals', (
        select coalesce(jsonb_agg(distinct s order by s), '[]'::jsonb)
        from private.wa_messages q, unnest(q.signals) s
        where q.user_id = uid and q.chat_key = c.chat_key and q.dir = 'in' and q.at > coalesce(lo.at, '-infinity'::timestamptz)),
      'unanswered_from', (
        select coalesce(jsonb_agg(distinct q.sender_name), '[]'::jsonb)
        from private.wa_messages q
        where q.user_id = uid and q.chat_key = c.chat_key and q.dir = 'in' and q.at > coalesce(lo.at, '-infinity'::timestamptz) and q.sender_name is not null),
      'unanswered_excerpts', (
        select coalesce(jsonb_agg(e.excerpt order by e.at), '[]'::jsonb)
        from (select q.excerpt, q.at from private.wa_messages q
              where q.user_id = uid and q.chat_key = c.chat_key and q.dir = 'in' and q.at > coalesce(lo.at, '-infinity'::timestamptz)
                and q.excerpt is not null order by q.at desc limit 3) e),
      'last_out_signals', coalesce(to_jsonb(lo.signals), '[]'::jsonb), 'last_out_excerpt', lo.excerpt
    ) as j
    from private.wa_chats c
    cross join lateral (select m.at, m.dir from private.wa_messages m where m.user_id = uid and m.chat_key = c.chat_key order by m.at desc limit 1) last
    left join lateral (select m.at from private.wa_messages m where m.user_id = uid and m.chat_key = c.chat_key and m.dir = 'in' order by m.at desc limit 1) li on true
    left join lateral (select m.at, m.signals, m.excerpt from private.wa_messages m where m.user_id = uid and m.chat_key = c.chat_key and m.dir = 'out' order by m.at desc limit 1) lo on true
    cross join lateral (
      select count(*) filter (where m.dir = 'in') as n_in, count(*) filter (where m.dir = 'out') as n_out,
             count(*) filter (where m.dir = 'in' and 'question' = any (m.signals)) as n_q
      from private.wa_messages m where m.user_id = uid and m.chat_key = c.chat_key and m.at >= p_since) w
    cross join lateral (
      select count(*) as n,
             -- "ok", "thanks", "👍": nothing to answer.
             count(*) filter (where cardinality(m.signals) > 0 and m.signals <@ array['thanks', 'greeting']::text[]) as acks,
             min(m.at) as since, min(m.due) as due
      from private.wa_messages m
      where m.user_id = uid and m.chat_key = c.chat_key and m.dir = 'in' and m.at > coalesce(lo.at, '-infinity'::timestamptz)) u
    where c.user_id = uid
      and (case when p_chats is null then last.at >= least(p_since, now() - interval '14 days') else c.chat_key = any (p_chats) end)
    order by last.at desc
    limit least(greatest(coalesce(p_limit, 300), 1), 300)
  ) x
$$;

-- Messages, newest first: in one chat, carrying any of the signals, one way, since a time.
create or replace function private.wa_find(uid uuid, p_since timestamptz, p_chat text, p_signals text[], p_dir text, p_limit integer)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'chat', m.chat_key, 'title', c.title, 'kind', c.kind, 'key', m.msg_key, 'at', private.ms(m.at), 'dir', m.dir,
      'sender', m.sender_name, 'type', m.type, 'chars', m.chars, 'words', m.words, 'signals', to_jsonb(m.signals),
      'due', m.due, 'excerpt', m.excerpt) order by m.at desc), '[]'::jsonb)
  from (
    select * from private.wa_messages q
    where q.user_id = uid and q.at >= p_since and (p_chat is null or q.chat_key = p_chat)
      and (p_signals is null or q.signals && p_signals) and (p_dir is null or q.dir = p_dir)
    order by q.at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 500)
  ) m
  join private.wa_chats c on c.user_id = uid and c.chat_key = m.chat_key
$$;

-- Is a collector set up, when did it last sync, what does it send, and how much is kept.
create or replace function private.wa_status(uid uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'connected', k.user_id is not null,
    'last_seen_at', private.ms(k.last_seen_at),
    'source', coalesce(k.source, '{}'::jsonb),
    'rules', k.rules,
    'retention_days', coalesce(k.retention_days, 60),
    'chats', (select count(*) from private.wa_chats c where c.user_id = uid),
    'messages', (select count(*) from private.wa_messages m where m.user_id = uid),
    'oldest_at', (select private.ms(min(m.at)) from private.wa_messages m where m.user_id = uid),
    'newest_at', (select private.ms(max(m.at)) from private.wa_messages m where m.user_id = uid))
  from (select uid as id) me
  left join private.wa_keys k on k.user_id = me.id
$$;

revoke all on function private.wa_user(text, text), private.wa_rollup(uuid, timestamptz, text[], integer),
  private.wa_find(uuid, timestamptz, text, text[], text, integer), private.wa_status(uuid) from public;

-- Run once in the SQL editor with the sha256 `collect.mjs init` prints (docs/whatsapp.md). Not callable through the
-- API. With one account (the app's rule) no email is needed; running it again replaces the key.
create or replace function private.set_whatsapp_key_hash(p_hash text, p_email text default null)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  uid uuid;
begin
  if lower(coalesce(p_hash, '')) !~ '^[0-9a-f]{64}$' then return 'expected 64 hex characters: the sha256 that collect.mjs init printed'; end if;
  if p_email is null then
    if (select count(*) from auth.users) <> 1 then return 'there is more than one account: pass your email as the second argument'; end if;
    select u.id into uid from auth.users u;
  else
    select u.id into uid from auth.users u where lower(u.email) = lower(p_email);
  end if;
  if uid is null then return 'no account with that email'; end if;
  insert into private.wa_keys (user_id, key_sha256) values (uid, lower(p_hash))
  on conflict (user_id) do update set key_sha256 = excluded.key_sha256, created_at = now(), last_seen_at = null;
  return 'ok';
end;
$$;

-- Delete everything WhatsApp: the collector's key, chats, messages and the list of what the automations made. The
-- tasks they made stay in your planner, as ordinary tasks.
create or replace function private.forget_whatsapp(p_email text default null)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  uid uuid;
begin
  if p_email is null then
    if (select count(*) from auth.users) <> 1 then return 'there is more than one account: pass your email'; end if;
    select u.id into uid from auth.users u;
  else
    select u.id into uid from auth.users u where lower(u.email) = lower(p_email);
  end if;
  if uid is null then return 'no account with that email'; end if;
  delete from private.wa_messages where user_id = uid;
  delete from private.wa_chats where user_id = uid;
  delete from private.wa_made where user_id = uid;
  delete from private.wa_keys where user_id = uid;
  return 'ok';
end;
$$;

revoke all on function private.set_whatsapp_key_hash(text, text), private.forget_whatsapp(text) from public;

/* ---------- the collector's: MCP_SERVER_KEY and the collector's key ---------- */

-- Store a batch (lib/whatsapp.ts validates it first): up to 500 chats and 1000 messages. Words from a chat that isn't
-- listed for excerpts are dropped; anything older than the retention is dropped and pruned.
create or replace function public.wa_ingest(p_key text, p_token_sha256 text, p_batch jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := private.wa_user(p_key, p_token_sha256);
  chats jsonb := coalesce(p_batch -> 'chats', '[]'::jsonb);
  msgs jsonb := coalesce(p_batch -> 'messages', '[]'::jsonb);
  keep integer;
  n_chats integer;
  n_msgs integer;
  pruned integer;
begin
  if jsonb_typeof(p_batch) is distinct from 'object' or jsonb_typeof(chats) <> 'array' or jsonb_typeof(msgs) <> 'array'
     or jsonb_array_length(chats) > 500 or jsonb_array_length(msgs) > 1000 then
    raise exception 'wa: expected a batch of up to 500 chats and 1000 messages' using errcode = '22023';
  end if;
  keep := least(365, greatest(7, coalesce((p_batch ->> 'retention_days')::integer, 60)));
  update private.wa_keys set last_seen_at = now(), source = coalesce(p_batch -> 'source', '{}'::jsonb),
    rules = case when jsonb_typeof(p_batch -> 'rules') = 'object' then p_batch -> 'rules' end, retention_days = keep
  where user_id = uid;

  insert into private.wa_chats as c (user_id, chat_key, kind, title, excerpts, updated_at)
  select uid, r.key, r.kind, nullif(left(r.title, 80), ''), coalesce(r.excerpts, false), now()
  from jsonb_to_recordset(chats) as r(key text, kind text, title text, excerpts boolean)
  on conflict (user_id, chat_key) do update set kind = excluded.kind, title = excluded.title, excerpts = excluded.excerpts, updated_at = now();
  get diagnostics n_chats = row_count;

  insert into private.wa_messages as m (user_id, chat_key, msg_key, at, dir, sender_key, sender_name, type, chars, words, signals, due, excerpt)
  select uid, r.chat, r.key, to_timestamp(r.at / 1000.0), r.dir, r.sender, nullif(left(r.sender_name, 80), ''), r.type,
    coalesce(r.chars, 0), coalesce(r.words, 0),
    coalesce((select array_agg(distinct s order by s) from jsonb_array_elements_text(coalesce(r.signals, '[]'::jsonb)) s), '{}'),
    r.due, case when c.excerpts then nullif(left(r.excerpt, 280), '') end
  from jsonb_to_recordset(msgs) as r(chat text, key text, at bigint, dir text, sender text, sender_name text, type text,
    chars integer, words integer, signals jsonb, due date, excerpt text)
  join private.wa_chats c on c.user_id = uid and c.chat_key = r.chat
  where r.at > (extract(epoch from now() - make_interval(days => keep)) * 1000)::bigint
  on conflict (user_id, chat_key, msg_key) do update set at = excluded.at, dir = excluded.dir, sender_key = excluded.sender_key,
    sender_name = excluded.sender_name, type = excluded.type, chars = excluded.chars, words = excluded.words,
    signals = excluded.signals, due = excluded.due, excerpt = excluded.excerpt, received_at = now();
  get diagnostics n_msgs = row_count;

  delete from private.wa_messages where user_id = uid and at < now() - make_interval(days => keep);
  get diagnostics pruned = row_count;
  delete from private.wa_chats c where c.user_id = uid and c.updated_at < now() - make_interval(days => keep)
    and not exists (select 1 from private.wa_messages m where m.user_id = uid and m.chat_key = c.chat_key);
  delete from private.wa_made where user_id = uid and made_at < now() - interval '90 days';
  return jsonb_build_object('stored', n_msgs, 'chats', n_chats, 'skipped', jsonb_array_length(msgs) - n_msgs, 'pruned', pruned);
end;
$$;

-- What the automations need: chats active in the last 14 days, what you promised in the last 3, and the tasks they made.
create or replace function public.wa_state(p_key text, p_token_sha256 text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := private.wa_user(p_key, p_token_sha256);
begin
  return jsonb_build_object(
    'chats', private.wa_rollup(uid, now() - interval '1 day', null, 300),
    'promises', private.wa_find(uid, now() - interval '3 days', null, array['commitment'], 'out', 200),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'status', t.status, 'title', t.title) order by t.id)
      from public.tasks t where t.user_id = uid and t.id like 'wa-%'), '[]'::jsonb),
    'made', coalesce((select jsonb_agg(jsonb_build_object('id', x.task_id, 'made_at', private.ms(x.made_at), 'closed_at', private.ms(x.closed_at)) order by x.task_id)
      from private.wa_made x where x.user_id = uid), '[]'::jsonb));
end;
$$;

-- Make the automations' new tasks (up to 50, ids starting "wa-") and tick off the ones whose reason has passed (you
-- replied). A task they made before isn't made again, so one you deleted stays deleted; one is ticked off only once,
-- so one you reopened stays open; and nothing else about a task is ever changed here.
create or replace function public.wa_put(p_key text, p_token_sha256 text, p_rows jsonb, p_closed text[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := private.wa_user(p_key, p_token_sha256);
  stamp bigint := (extract(epoch from now()) * 1000)::bigint;
  made integer;
  closed integer;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 50 or coalesce(cardinality(p_closed), 0) > 200 then
    raise exception 'wa: expected up to 50 rows and 200 ids' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as r(id text) where r.id is null or r.id !~ '^wa-[a-z0-9-]{4,60}$')
     or exists (select 1 from unnest(coalesce(p_closed, '{}')) x where x !~ '^wa-[a-z0-9-]{4,60}$') then
    raise exception 'wa: the automations only touch their own tasks (ids starting wa-)' using errcode = '42501';
  end if;
  insert into public.tasks as t (user_id, id, title, raw, notes, priority, minutes, start, due, status, created, sort_order, done_at,
    external_id, label, goal, updated_at)
  select uid, r.id, r.title, '', coalesce(r.notes, ''), r.priority, r.minutes, null, r.due, 'open', r.created, r.sort_order,
    null, null, r.label, r.goal, r.updated_at
  from jsonb_to_recordset(p_rows) as r(id text, title text, notes text, priority smallint, minutes integer, due date,
    created bigint, sort_order bigint, label text, goal text, updated_at bigint)
  where not exists (select 1 from private.wa_made x where x.user_id = uid and x.task_id = r.id)
  on conflict (user_id, id) do nothing;
  get diagnostics made = row_count;
  insert into private.wa_made (user_id, task_id)
  select uid, r.id from jsonb_to_recordset(p_rows) as r(id text) on conflict do nothing;

  update public.tasks t set status = 'done', done_at = stamp, updated_at = greatest(stamp, t.updated_at + 1)
  where t.user_id = uid and t.id = any (coalesce(p_closed, '{}')) and t.status = 'open'
    and exists (select 1 from private.wa_made x where x.user_id = uid and x.task_id = t.id and x.closed_at is null);
  get diagnostics closed = row_count;
  update private.wa_made set closed_at = now() where user_id = uid and task_id = any (coalesce(p_closed, '{}')) and closed_at is null;
  return jsonb_build_object('made', made, 'closed', closed);
end;
$$;

/* ---------- a connection to Claude's: read-only ---------- */

create or replace function public.mcp_wa_status(p_key text, p_access_sha256 text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g private.mcp_grants := private.mcp_grant(p_key, p_access_sha256);
begin
  return private.wa_status(g.user_id);
end;
$$;

create or replace function public.mcp_wa_chats(p_key text, p_access_sha256 text, p_since_ms bigint, p_chats text[], p_limit integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g private.mcp_grants := private.mcp_grant(p_key, p_access_sha256);
begin
  return private.wa_rollup(g.user_id, to_timestamp(coalesce(p_since_ms, 0) / 1000.0), p_chats, p_limit);
end;
$$;

create or replace function public.mcp_wa_messages(p_key text, p_access_sha256 text, p_since_ms bigint, p_chat text, p_signals text[],
  p_dir text, p_limit integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g private.mcp_grants := private.mcp_grant(p_key, p_access_sha256);
begin
  return private.wa_find(g.user_id, to_timestamp(coalesce(p_since_ms, 0) / 1000.0), p_chat, p_signals, p_dir, p_limit);
end;
$$;

revoke all on function public.wa_ingest(text, text, jsonb), public.wa_state(text, text), public.wa_put(text, text, jsonb, text[]),
  public.mcp_wa_status(text, text), public.mcp_wa_chats(text, text, bigint, text[], integer),
  public.mcp_wa_messages(text, text, bigint, text, text[], text, integer)
  from public, authenticated;
grant execute on function public.wa_ingest(text, text, jsonb), public.wa_state(text, text), public.wa_put(text, text, jsonb, text[]),
  public.mcp_wa_status(text, text), public.mcp_wa_chats(text, text, bigint, text[], integer),
  public.mcp_wa_messages(text, text, bigint, text, text[], text, integer)
  to anon;
