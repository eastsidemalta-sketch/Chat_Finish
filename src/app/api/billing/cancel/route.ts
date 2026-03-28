import { NextResponse } from "next/server";

import { getUserFromBearer } from "@/lib/client-area/auth-session";
import { cancelSubscription } from "@/lib/client-area/stripe-billing";
import { getClientAreaSupabaseAdmin } from "@/lib/client-area/supabase-service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await getUserFromBearer(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: { cancelAtPeriodEnd?: boolean } = {};
  try {
    body = (await request.json()) as { cancelAtPeriodEnd?: boolean };
  } catch {
    /* empty body ok */
  }
  const cancelAtPeriodEnd = body.cancelAtPeriodEnd !== false;

  try {
    const supabase = getClientAreaSupabaseAdmin();
    const { data: row, error } = await supabase
      .from("client_area_billing_sync")
      .select("stripe_subscription_id")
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
      return NextResponse.json({ error: "No subscription" }, { status: 400 });
    }

    const sub = await cancelSubscription(subId, { cancelAtPeriodEnd });
    return NextResponse.json({
      success: true,
      status: sub.status,
      cancel_at_period_end: sub.cancel_at_period_end,
    });
  } catch {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
