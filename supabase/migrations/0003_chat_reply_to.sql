-- BaconHouse — Migration 0003: Dedicated reply_to JSONB column for Chat Quote-to-Reply
-- Run once in Supabase Dashboard -> SQL Editor (idempotent / safe to re-run).

alter table public.messages
  add column if not exists reply_to jsonb;

-- Clean up any test messages previously saved with the temporary `[[reply:{...}]]\n` prefix
update public.messages
set
  reply_to = substring(body from '^\[\[reply:(\{.*?\})\]\]')::jsonb,
  body = regexp_replace(body, '^\[\[reply:\{.*?\}\]\]\r?\n', '')
where body like '[[reply:{%';
