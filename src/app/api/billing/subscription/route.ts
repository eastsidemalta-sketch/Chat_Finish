import { NextResponse } from "next/server";

import { getUserFromBearer } from "@/lib/client-area/auth-session";
import { getSubscription } from "@/lib/client-area/stripe-billing";
import { getClientAreaSupabaseAdmin } from "@/lib/client-area/supabase-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await getUserFromBearer(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const supabase = getClientAreaSupabaseAdmin();
    const { data: row, error } = await supabase
      .from("client_area_billing_sync")
      .select(
        "stripe_customer_id, stripe_subscription_id, subscription_status, updated_at",
      )
      .eq("user_id", auth.user.id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: 500 },
      );
    }

    const subId =
      row && typeof row.stripe_subscription_id === "string"
        ? row.stripe_subscription_id
        : null;

    if (!subId) {
      return NextResponse.json({
        subscription: null,
        cached: row ?? null,
      });
    }

    const sub = await getSubscription(subId);
    const firstItem = sub.items.data[0];
    return NextResponse.json({
      subscription: {
        id: sub.id,
        status: sub.status,
        cancel_at_period_end: sub.cancel_at_period_end,
        current_period_end: firstItem?.current_period_end ?? null,
        current_period_start: firstItem?.current_period_start ?? null,
        items: sub.items.data.map((i) => ({
          price_id: i.price?.id,
          product_id:
            typeof i.price?.product === "string"
              ? i.price.product
              : i.price?.product?.id,
        })),
      },
      cached: row ?? null,
    });
  } catch {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
