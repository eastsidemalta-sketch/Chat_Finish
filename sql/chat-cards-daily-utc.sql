-- Conteggio carte tirate nel giorno UTC corrente (free, visitDayOffset 1 o 2 — max 2/giorno).
-- Esegui nel SQL Editor di Supabase se vedi: column users.chat_cards_last_utc_day does not exist

alter table public.users
  add column if not exists chat_cards_last_utc_day text null;

alter table public.users
  add column if not exists chat_cards_count_on_last_utc_day integer not null default 0;

comment on column public.users.chat_cards_last_utc_day is
  'Giorno UTC (YYYY-MM-DD) dell''ultimo aggiornamento del contatore carte giornaliere (giorni funnel 1–2).';

comment on column public.users.chat_cards_count_on_last_utc_day is
  'Numero di carte tirate in chat_cards_last_utc_day (max 2 per free giorni 1–2).';
