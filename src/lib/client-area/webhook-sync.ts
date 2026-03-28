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

export async function syncSubscriptionToBillingTable(
  sub: Stripe.Subscription,
): Promise<void> {
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const email = await resolveCustomerEmail(customerId);
  if (!email) return;
  const userId = await findUserIdByEmail(email);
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
}
