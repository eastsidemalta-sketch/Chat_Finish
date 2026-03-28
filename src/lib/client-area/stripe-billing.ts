import type Stripe from "stripe";

import { getStripeServer } from "@/lib/client-area/stripe-server";

/**
 * Fatture live da Stripe (nessun salvataggio DB).
 */
export async function getCustomerInvoices(
  customerId: string,
  limit = 20,
): Promise<Stripe.Invoice[]> {
  const stripe = getStripeServer();
  const list = await stripe.invoices.list({
    customer: customerId,
    limit,
  });
  return list.data;
}

/**
 * Abbonamento live da Stripe.
 */
export async function getSubscription(
  subscriptionId: string,
): Promise<Stripe.Subscription> {
  const stripe = getStripeServer();
  return stripe.subscriptions.retrieve(subscriptionId);
}

/**
 * Cancellazione abbonamento (alla fine del periodo o immediata in base a params).
 */
export async function cancelSubscription(
  subscriptionId: string,
  params?: { cancelAtPeriodEnd?: boolean },
): Promise<Stripe.Subscription> {
  const stripe = getStripeServer();
  const cancelAtPeriodEnd = params?.cancelAtPeriodEnd ?? true;
  if (cancelAtPeriodEnd) {
    return stripe.subscriptions.update(subscriptionId, {
      cancel_at_period_end: true,
    });
  }
  return stripe.subscriptions.cancel(subscriptionId);
}
