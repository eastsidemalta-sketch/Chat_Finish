import { NextResponse } from "next/server";

import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: Request) {
  try {
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) {
      return NextResponse.json(
        { error: "Missing STRIPE_SECRET_KEY" },
        { status: 500 },
      );
    }

    const body = (await request.json()) as { priceId?: unknown };
    const priceId =
      typeof body.priceId === "string" && body.priceId.trim()
        ? body.priceId.trim()
        : "";

    if (!priceId) {
      return NextResponse.json({ error: "priceId is required" }, { status: 400 });
    }

    // Ricava user_id da Bearer token per passarlo ai metadata Stripe
    let supabaseUserId: string | null = null;
    const authHeader = request.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (token) {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
      );
      const { data } = await supabase.auth.getUser(token);
      supabaseUserId = data.user?.id ?? null;
    }

    const stripe = new Stripe(secret);

    const origin =
      request.headers.get("origin") ?? new URL(request.url).origin;

    const caminoPriceId =
      process.env.NEXT_PUBLIC_STRIPE_PRICE_CAMINO_INTERIOR?.trim() ?? "";
    const visionPriceId =
      process.env.NEXT_PUBLIC_STRIPE_PRICE_VISION_PROFUNDA?.trim() ?? "";

    let successUrl = `${origin}/reading?success=true&plan=basic`;
    if (visionPriceId && priceId === visionPriceId) {
      successUrl = `${origin}/reading?success=true&plan=premium`;
    } else if (caminoPriceId && priceId === caminoPriceId) {
      successUrl = `${origin}/reading?success=true&plan=basic`;
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: successUrl,
      cancel_url: `${origin}/paywall`,
      subscription_data: {
        trial_period_days: 3,
        ...(supabaseUserId ? { metadata: { supabase_user_id: supabaseUserId } } : {}),
      },
    });

    if (!session.url) {
      return NextResponse.json(
        { error: "No checkout URL" },
        { status: 500 },
      );
    }

    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
  }
}
