-- Step 3 funnel: primo giorno (UTC) — limite 3 carte e 10 messaggi assistente
-- Esegui su Supabase SQL Editor quando sei pronto.

alter table public.users
  add column if not exists funnel_anchor_date date;

alter table public.users
  add column if not exists funnel_d1_card_count integer not null default 0;

comment on column public.users.funnel_anchor_date is 'UTC calendar day when funnel counters started (primo giorno).';
comment on column public.users.funnel_d1_card_count is 'Carte tirate nel giorno di ancoraggio (max 3 in free day-1).';
