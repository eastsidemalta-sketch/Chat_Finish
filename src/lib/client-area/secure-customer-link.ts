import { getClientAreaSupabaseAdmin } from "./supabase-service";

/**
 * Collegamento esplicito Stripe customer ↔ utente (nuovo flusso; non sostituisce il legacy).
 */
export async function linkCustomerToUser(
  userId: string,
  stripeCustomerId: string,
): Promise<void> {
  const supabase = getClientAreaSupabaseAdmin();
  const { error } = await supabase.from("client_area_customer_map").upsert(
    {
      user_id: userId,
      stripe_customer_id: stripeCustomerId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) {
    throw new Error(error.message);
  }
}

export async function getCustomerIdFromUser(
  userId: string,
): Promise<string | null> {
  const supabase = getClientAreaSupabaseAdmin();
  const { data, error } = await supabase
    .from("client_area_customer_map")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) return null;
  return typeof data?.stripe_customer_id === "string"
    ? data.stripe_customer_id
    : null;
}

/**
 * Lookup inverso per fast-path webhook (O(1) su indice).
 */
export async function getUserIdFromStripeCustomerId(
  stripeCustomerId: string,
): Promise<string | null> {
  const supabase = getClientAreaSupabaseAdmin();
  const { data, error } = await supabase
    .from("client_area_customer_map")
    .select("user_id")
    .eq("stripe_customer_id", stripeCustomerId)
    .maybeSingle();

  if (error) return null;
  return typeof data?.user_id === "string" ? data.user_id : null;
}
