-- Inizio conteggio messaggi assistente per limite free (10): solo dopo login / nuova sessione browser.
-- Esegui nel SQL Editor di Supabase se vedi: column users.chat_free_quota_since does not exist

alter table public.users
  add column if not exists chat_free_quota_since timestamptz null;

comment on column public.users.chat_free_quota_since is
  'Solo messaggi assistant con created_at >= questo timestamp contano per il tetto 10 (free); impostato a ogni nuovo chatSessionId post-login.';
