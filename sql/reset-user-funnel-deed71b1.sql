-- Reset funnel / contatori chat per un utente (test o sblocco paywall).
-- User: deed71b1-1f02-4179-ab68-a9936b91b8a6
-- Esegui nel SQL Editor di Supabase.

begin;

update public.users
set
  funnel_anchor_date = (now() at time zone 'utc')::date,
  funnel_d1_card_count = 0,
  cards_shown = 0,
  last_topic = null,
  last_timeframe = null,
  last_card_name = null,
  chat_draw_session_id = null
where id = 'deed71b1-1f02-4179-ab68-a9936b91b8a6';

-- Opzionale: azzera anche lo storico messaggi (limite 10 assistente/giorno).
-- Scommenta solo se vuoi cancellare tutta la chat di questo utente:
-- delete from public.messages
-- where user_id = 'deed71b1-1f02-4179-ab68-a9936b91b8a6';

commit;
