import type Stripe from "stripe";

import { getStripeServer } from "@/lib/client-area/stripe-server";
import { getClientAreaSupabaseAdmin } from "@/lib/client-area/supabase-service";

async function findUserIdByEmail(email: string): Promise<string | null> {
  const supabase = getClientAreaSupabaseAdmin();
  const { data, error } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (error || !data?.users?.length) return null;
  const u = data.users.find(
    (x) => x.email?.toLowerCase() === email.toLowerCase(),
  );
  return u?.id ?? null;
}

async function resolveCustomerEmail(
  customerId: string,
): Promise<string | null> {
  const stripe = getStripeServer();
  const c = await stripe.customers.retrieve(customerId);
  if (c.deleted || !("email" in c) || !c.email) return null;
  return c.email;
}

function planFromSubscription(sub: Stripe.Subscription): "basic" | "premium" | "free" {
  if (sub.status !== "active" && sub.status !== "trialing") return "free";
  const priceId = sub.items.data[0]?.price?.id ?? "";
  const visionPriceId = process.env.NEXT_PUBLIC_STRIPE_PRICE_VISION_PROFUNDA?.trim() ?? "";
  if (visionPriceId && priceId === visionPriceId) return "premium";
  return "basic";
}

async function resolveUserIdForSubscription(
  sub: Stripe.Subscription,
): Promise<string | null> {
  // Percorso veloce: user_id nei metadata della subscription
  const metaId = sub.metadata?.supabase_user_id;
  if (typeof metaId === "string" && metaId.trim()) return metaId.trim();

  // Fallback: ricerca per email del customer Stripe
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const email = await resolveCustomerEmail(customerId);
  if (!email) return null;
  return findUserIdByEmail(email);
}

export async function syncSubscriptionToBillingTable(
  sub: Stripe.Subscription,
): Promise<void> {
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = await resolveUserIdForSubscription(sub);
  if (!userId) return;

  const supabase = getClientAreaSupabaseAdmin();
  await supabase.from("client_area_billing_sync").upsert(
    {
      user_id: userId,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      subscription_status: sub.status,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  const plan = planFromSubscription(sub);
  await supabase.from("users").update({ plan }).eq("id", userId);
}

export async function markSubscriptionCanceled(
  subscriptionId: string,
): Promise<void> {
  const supabase = getClientAreaSupabaseAdmin();
  await supabase
    .from("client_area_billing_sync")
    .update({
      subscription_status: "canceled",
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_subscription_id", subscriptionId);

  const { data: row } = await supabase
    .from("client_area_billing_sync")
    .select("user_id")
    .eq("stripe_subscription_id", subscriptionId)
    .maybeSingle();
  if (row?.user_id) {
    await supabase.from("users").update({ plan: "free" }).eq("id", row.user_id);
  }
}
