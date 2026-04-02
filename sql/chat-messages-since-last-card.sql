-- Contatore messaggi utente dopo l'ultimo tiro con carta (forza nuovo tiro dopo max N messaggi senza carta).
-- Esegui nel SQL Editor di Supabase se vedi: column users.chat_messages_since_last_card does not exist

alter table public.users
  add column if not exists chat_messages_since_last_card integer not null default 0;

comment on column public.users.chat_messages_since_last_card is
  'Messaggi utente completati dall''ultima risposta con carta; a soglia si forza un nuovo tiro (allineato a POST /api/chat).';
