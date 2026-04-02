-- Sessione estrazione chat: evita due carte uguali di fila nella stessa sessione browser;
-- dopo logout/login il client invia un nuovo id e la stessa carta può riuscire.
-- Esegui nel SQL Editor di Supabase se vedi: column users.chat_draw_session_id does not exist

alter table public.users
  add column if not exists chat_draw_session_id text null;

comment on column public.users.chat_draw_session_id is
  'UUID sessione client (sessionStorage); allineato a POST /api/chat; se cambia = nuovo login/tab.';
