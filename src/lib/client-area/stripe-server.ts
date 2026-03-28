import Stripe from "stripe";

let stripeSingleton: Stripe | null = null;

/** Istanza Stripe server-side (solo moduli client-area). */
export function getStripeServer(): Stripe {
  if (stripeSingleton) return stripeSingleton;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not set");
  }
  stripeSingleton = new Stripe(key);
  return stripeSingleton;
}
