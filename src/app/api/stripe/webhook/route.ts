import { NextResponse } from "next/server";
import Stripe from "stripe";

import { getStripeServer } from "@/lib/client-area/stripe-server";
import {
  markSubscriptionCanceled,
  syncSubscriptionToBillingTable,
} from "@/lib/client-area/webhook-sync";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET missing" },
      { status: 500 },
    );
  }

  const rawBody = await request.text();
  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const stripe = getStripeServer();
    event = stripe.webhooks.constructEvent(rawBody, sig, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "invoice.paid":
      case "invoice.payment_failed": {
        const inv = event.data.object as Stripe.Invoice;
        const subRef = inv.parent?.subscription_details?.subscription;
        const subId =
          typeof subRef === "string" ? subRef : subRef?.id ?? null;
        if (subId) {
          const stripe = getStripeServer();
          const sub = await stripe.subscriptions.retrieve(subId);
          await syncSubscriptionToBillingTable(sub);
        }
        break;
      }
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        await syncSubscriptionToBillingTable(sub);
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        await markSubscriptionCanceled(sub.id);
        break;
      }
      default:
        break;
    }
  } catch (e) {
    console.error("[stripe webhook client-area]", e);
    return NextResponse.json({ received: true, error: "sync_failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
