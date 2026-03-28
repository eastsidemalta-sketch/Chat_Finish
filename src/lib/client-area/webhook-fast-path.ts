import type Stripe from "stripe";

import { logInfo } from "./logger";
import { getClientAreaSupabaseAdmin } from "./supabase-service";
import { getUserIdFromStripeCustomerId } from "./secure-customer-link";
import { syncSubscriptionToBillingTable } from "./webhook-sync";

/**
 * Aggiorna `client_area_billing_sync` quando l'utente è già noto dalla mappa sicura.
 */
async function upsertBillingSyncFromMappedUser(
  userId: string,
  customerId: string,
  sub: Stripe.Subscription,
): Promise<void> {
  const supabase = getClientAreaSupabaseAdmin();
  const { error } = await supabase.from("client_area_billing_sync").upsert(
    {
      user_id: userId,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      subscription_status: sub.status,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Risolve l'utente solo tramite `client_area_customer_map` (nessun fallback).
 * Per webhook v2: se null, chiamare il fallback legacy separatamente.
 */
export async function resolveUserIdForStripeCustomer(
  stripeCustomerId: string,
): Promise<string | null> {
  return getUserIdFromStripeCustomerId(stripeCustomerId);
}

/**
 * Sincronizza subscription su billing sync:
 * - se esiste riga in `client_area_customer_map` → percorso veloce (no scan email);
 * - altrimenti delega a `syncSubscriptionToBillingTable` (comportamento attuale).
 *
 * Non modificare l'endpoint webhook esistente: questo è per integrazioni future (es. webhook v2).
 */
export async function syncSubscriptionWithFastPath(
  sub: Stripe.Subscription,
): Promise<{ path: "customer_map" | "email_scan" }> {
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer.id;

  const userId = await getUserIdFromStripeCustomerId(customerId);

  if (userId) {
    await upsertBillingSyncFromMappedUser(userId, customerId, sub);
    logInfo("webhook", "subscription_sync_fast_path", {
      subscriptionId: sub.id,
      customerId,
    });
    return { path: "customer_map" };
  }

  await syncSubscriptionToBillingTable(sub);
  logInfo("webhook", "subscription_sync_email_fallback", {
    subscriptionId: sub.id,
    customerId,
  });
  return { path: "email_scan" };
}
