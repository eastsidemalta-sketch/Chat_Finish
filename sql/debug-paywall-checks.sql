-- Debug paywall POST /api/chat (free: 3 carte O 10 risposte assistant nel giorno UTC dell’anchor).
-- Sostituisci USER_UUID e, nella (3), le due date UTC (inizio e fine giorno anchor).

-- (1) public.users — se plan ≠ 'free' → nessun paywall funnel.
SELECT id, email, plan, cards_shown, funnel_d1_card_count, funnel_anchor_date
FROM public.users
WHERE id = 'USER_UUID';

-- (2) Totale messaggi per ruolo (12 messaggi in chat = spesso 6 user + 6 assistant → limite 10 non raggiunto).
SELECT
  count(*) FILTER (WHERE role = 'assistant') AS assistant_messages,
  count(*) FILTER (WHERE role = 'user') AS user_messages
FROM public.messages
WHERE user_id = 'USER_UUID';

-- (3) Assistant nello stesso giorno UTC di funnel_anchor (come in countAssistantMessagesOnUtcDay).
-- Esempio anchor 2026-03-27:
SELECT count(*) AS assistant_on_anchor_day_utc
FROM public.messages
WHERE user_id = 'USER_UUID'
  AND role = 'assistant'
  AND created_at >= '2026-03-27T00:00:00.000Z'
  AND created_at < '2026-03-28T00:00:00.000Z';

-- (4) Il paywall (3 carte / 10 messaggi assistant) si applica anche agli account con role admin in /api/chat.
