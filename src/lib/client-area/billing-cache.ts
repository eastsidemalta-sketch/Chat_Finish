import { logError, logInfo } from "./logger";
import { getCustomerIdFromUser } from "./secure-customer-link";
import { getStripeServer } from "./stripe-server";
import { getClientAreaSupabaseAdmin } from "./supabase-service";

async function resolveStripeCustomerId(userId: string): Promise<string | null> {
  const mapped = await getCustomerIdFromUser(userId);
  if (mapped) return mapped;

  const supabase = getClientAreaSupabaseAdmin();
  const { data, error } = await supabase
    .from("client_area_billing_sync")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) return null;
  return typeof data?.stripe_customer_id === "string"
    ? data.stripe_customer_id
    : null;
}

async function resolveSubscriptionId(
  userId: string,
  customerId: string,
): Promise<string | null> {
  const supabase = getClientAreaSupabaseAdmin();
  const { data: cache } = await supabase
    .from("client_area_billing_cache")
    .select("stripe_subscription_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (typeof cache?.stripe_subscription_id === "string") {
    return cache.stripe_subscription_id;
  }

  const { data: sync } = await supabase
    .from("client_area_billing_sync")
    .select("stripe_subscription_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (typeof sync?.stripe_subscription_id === "string") {
    return sync.stripe_subscription_id;
  }

  const stripe = getStripeServer();
  const list = await stripe.subscriptions.list({
    customer: customerId,
    limit: 1,
  });
  return list.data[0]?.id ?? null;
}

/**
 * Legge lo stato da Stripe e aggiorna `client_area_billing_cache`.
 * Non collegare automaticamente alla UI: chiamare solo da endpoint nuovi o job.
 */
export async function refreshUserBillingStatus(
  userId: string,
): Promise<{ ok: boolean; reason?: string }> {
  try {
    const customerId = await resolveStripeCustomerId(userId);
    if (!customerId) {
      return { ok: false, reason: "no_stripe_customer" };
    }

    const subscriptionId = await resolveSubscriptionId(userId, customerId);
    if (!subscriptionId) {
      const supabase = getClientAreaSupabaseAdmin();
      await supabase.from("client_area_billing_cache").upsert(
        {
          user_id: userId,
          subscription_status: null,
          stripe_subscription_id: null,
          last_check: new Date().toISOString(),
          pending_cancel_at_period_end: false,
        },
        { onConflict: "user_id" },
      );
      logInfo("billing", "billing_cache_refreshed_no_subscription", {
        userId,
      });
      return { ok: true };
    }

    const stripe = getStripeServer();
    const sub = await stripe.subscriptions.retrieve(subscriptionId);

    const supabase = getClientAreaSupabaseAdmin();
    await supabase.from("client_area_billing_cache").upsert(
      {
        user_id: userId,
        subscription_status: sub.status,
        stripe_subscription_id: sub.id,
        last_check: new Date().toISOString(),
        pending_cancel_at_period_end: Boolean(sub.cancel_at_period_end),
      },
      { onConflict: "user_id" },
    );

    logInfo("billing", "billing_cache_refreshed", {
      userId,
      status: sub.status,
    });
    return { ok: true };
  } catch (e) {
    logError("billing", "billing_cache_refresh_failed", {
      userId,
      err: e instanceof Error ? e.message : String(e),
    });
    return { ok: false, reason: "stripe_or_db_error" };
  }
}

/**
 * Aggiornamento ottimistico locale (cache) dopo richiesta di cancellazione lato UI.
 * Non chiama Stripe e non modifica `client_area_billing_sync`.
 */
export async function optimisticCancelUpdate(userId: string): Promise<void> {
  const supabase = getClientAreaSupabaseAdmin();
  const { data: row } = await supabase
    .from("client_area_billing_cache")
    .select("subscription_status")
    .eq("user_id", userId)
    .maybeSingle();

  const status =
    typeof row?.subscription_status === "string" && row.subscription_status
      ? row.subscription_status
      : "active";

  await supabase.from("client_area_billing_cache").upsert(
    {
      user_id: userId,
      subscription_status: status,
      last_check: new Date().toISOString(),
      pending_cancel_at_period_end: true,
    },
    { onConflict: "user_id" },
  );

  logInfo("billing", "billing_cache_optimistic_cancel", { userId });
}
