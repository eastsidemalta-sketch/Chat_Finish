-- Colonne acquisition / A/B sulla tabella public.users (usate da POST /api/chat).
-- Esegui nel SQL Editor di Supabase se vedi: column users.source_id does not exist

alter table public.users
  add column if not exists source_id text;

alter table public.users
  add column if not exists country_id text;

alter table public.users
  add column if not exists variant_type text;

comment on column public.users.source_id is 'Codice sorgente traffico (first-touch, es. FB).';
comment on column public.users.country_id is 'Codice paese/market (first-touch, es. ES).';
comment on column public.users.variant_type is 'Variant funnel / tono (balanced, aggressive, …).';
