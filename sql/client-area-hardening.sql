-- Client Area — hardening layer (opzionale). Eseguire manualmente su Supabase.
-- Non modifica tabelle o policy esistenti; solo oggetti nuovi.

-- 1) Mappa sicura Stripe customer ↔ utente (lookup O(1), niente scan email)
CREATE TABLE IF NOT EXISTS client_area_customer_map (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  stripe_customer_id text NOT NULL UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_area_customer_map_stripe
  ON client_area_customer_map (stripe_customer_id);

-- 2) Cache billing opzionale (refresh diretto Stripe, UX / layer futuro)
CREATE TABLE IF NOT EXISTS client_area_billing_cache (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  subscription_status text,
  stripe_subscription_id text,
  last_check timestamptz NOT NULL DEFAULT now(),
  pending_cancel_at_period_end boolean NOT NULL DEFAULT false
);

-- 3) Staff (alternativa alla sola env whitelist)
CREATE TABLE IF NOT EXISTS client_area_staff (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE client_area_customer_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_area_billing_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_area_staff ENABLE ROW LEVEL SECURITY;

-- Solo accesso diretto utente: lettura propria cache / mappa (inserimenti via service role da API future)
CREATE POLICY "Users read own customer map"
  ON client_area_customer_map FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users read own billing cache"
  ON client_area_billing_cache FOR SELECT
  USING (auth.uid() = user_id);

-- Staff: nessuna policy anonima (solo service role in backend)
