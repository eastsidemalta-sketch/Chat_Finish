# Modulo Area clienti (standalone)

Codice isolato: non è collegato automaticamente al resto dell’app. Route UI: `/client-area`.

## Variabili d’ambiente

| Variabile | Uso |
|-----------|-----|
| `STRIPE_SECRET_KEY` | API Stripe (già tipica del progetto). |
| `STRIPE_WEBHOOK_SECRET` | Verifica firma webhook `POST /api/stripe/webhook`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Sessione utente (Bearer verso le API). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Idem. |
| `SUPABASE_SERVICE_ROLE_KEY` | Sync billing + ticket (solo server). |
| `RESEND_API_KEY` | Invio email (HTTP, modulo `email/resend.ts`). |
| `RESEND_FROM` | Mittente Resend (es. `Norya <noreply@...>`). |
| `CLIENT_AREA_ADMIN_EMAIL` | Destinatario notifiche nuovo ticket / risposta utente. |
| `CLIENT_AREA_STAFF_TOKEN` | Header `x-client-area-staff` per risposte staff sui ticket (opzionale). |

## SQL

Eseguire manualmente su Supabase lo script `sql/client-area-standalone.sql` (tabelle `client_area_*`).

## Stripe Dashboard

Webhook URL: `{ORIGIN}/api/stripe/webhook`  
Eventi: `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`.

## API (Bearer Supabase)

- `GET/POST /api/billing/...` — vedi cartelle sotto `src/app/api/billing/`.
- `POST /api/stripe/webhook` — solo Stripe (firma).
- `GET/POST /api/client-area/tickets` — ticket utente.
