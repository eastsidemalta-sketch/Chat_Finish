import type { User } from "@supabase/supabase-js";

import { getClientAreaSupabaseAdmin } from "@/lib/client-area/supabase-service";

const ACTIVE = new Set(["active", "trialing"]);

export type ClientAreaBillingRow = {
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
  updated_at: string;
};

/**
 * Legge stato sincronizzato da webhook (tabella client_area_billing_sync).
 * Area clienti è sempre navigabile; premium dipende da questo stato.
 */
export async function isUserPremium(user: User): Promise<boolean> {
  const supabase = getClientAreaSupabaseAdmin();
  const { data, error } = await supabase
    .from("client_area_billing_sync")
    .select("subscription_status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) return false;
  const s = data.subscription_status;
  return typeof s === "string" && ACTIVE.has(s);
}

/**
 * Regola lettura premium: subscription attiva in cache webhook.
 * Modulo standalone: non collegare a /reading senza integrazione esplicita.
 */
export async function canAccessReading(user: User): Promise<boolean> {
  return isUserPremium(user);
}
