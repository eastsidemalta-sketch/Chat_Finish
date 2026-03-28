-- Client Area (standalone): eseguire manualmente su Supabase SQL Editor.
-- NON modifica tabelle esistenti; solo oggetti nuovi.

CREATE TABLE IF NOT EXISTS client_area_billing_sync (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  stripe_customer_id text UNIQUE,
  stripe_subscription_id text,
  subscription_status text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_area_billing_sync_customer
  ON client_area_billing_sync (stripe_customer_id);

CREATE TABLE IF NOT EXISTS client_area_support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_area_tickets_user
  ON client_area_support_tickets (user_id);

CREATE TABLE IF NOT EXISTS client_area_support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES client_area_support_tickets (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  body text NOT NULL,
  is_staff boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_area_messages_ticket
  ON client_area_support_messages (ticket_id);

ALTER TABLE client_area_billing_sync ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_area_support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_area_support_messages ENABLE ROW LEVEL SECURITY;

-- Service role bypassa RLS; per client diretto (opzionale):
CREATE POLICY "Users read own billing sync"
  ON client_area_billing_sync FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users read own tickets"
  ON client_area_support_tickets FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own tickets"
  ON client_area_support_tickets FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users read own messages"
  ON client_area_support_messages FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own messages"
  ON client_area_support_messages FOR INSERT
  WITH CHECK (auth.uid() = user_id);
