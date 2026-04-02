/**
 * Client-only acquisition / conversion helpers. Safe no-ops if pixels are not loaded.
 * UTM key must match product: localStorage("norya_utm_source").
 */

import { normalizeVariantType } from "@/lib/experiments/assignVariant";
import { supabase } from "@/lib/supabase/client";

export const NORYA_UTM_SOURCE_KEY = "norya_utm_source";

export const NORYA_SOURCE_ID_KEY = "norya_source_id";
export const NORYA_COUNTRY_ID_KEY = "norya_country_id";
export const NORYA_VARIANT_TYPE_KEY = "norya_variant_type";

const REG_TRACKED_PREFIX = "norya_complete_registration_";

function getStoredUtmSource(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const v = localStorage.getItem(NORYA_UTM_SOURCE_KEY);
    return v?.trim() || undefined;
  } catch {
    return undefined;
  }
}

function getTrafficSourceForAnalytics(): string {
  if (typeof window === "undefined") return "unknown";
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get("utm_source");
    const utm = utmSource?.trim() || "";

    let stored: string | null = null;
    try {
      stored = localStorage.getItem("analytics_source");
    } catch {
      /* private mode */
    }

    const source =
      utm ||
      (stored?.trim() || "") ||
      document.referrer ||
      "unknown";

    try {
      localStorage.setItem("analytics_source", source);
    } catch {
      /* private mode */
    }

    return source;
  } catch {
    return "unknown";
  }
}

/** Read utm_source from URL and persist when present (homepage). */
export function captureUtmFromSearch(): void {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = params.get("utm_source");
    if (utm?.trim()) {
      localStorage.setItem(NORYA_UTM_SOURCE_KEY, utm.trim());
    }
  } catch {
    /* private mode */
  }
}

/**
 * Legge source_id, country_id, variant_type (o funnel) dalla query e li salva in localStorage.
 * First-touch sul profilo avviene lato API al primo messaggio autenticato.
 */
export function captureAcquisitionFromSearch(): void {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get("source_id")?.trim();
    const cid = params.get("country_id")?.trim();
    const vtRaw =
      params.get("variant_type")?.trim() ||
      params.get("funnel")?.trim();
    if (sid) localStorage.setItem(NORYA_SOURCE_ID_KEY, sid);
    if (cid) localStorage.setItem(NORYA_COUNTRY_ID_KEY, cid);
    if (vtRaw) {
      localStorage.setItem(
        NORYA_VARIANT_TYPE_KEY,
        normalizeVariantType(vtRaw),
      );
    }
  } catch {
    /* private mode */
  }
}

export type AcquisitionPayload = {
  source_id?: string;
  country_id?: string;
  variant_type?: string;
};

/** Valori da inviare nel body di /api/chat (merge con profilo server-side). */
export function getStoredAcquisitionForApi(): AcquisitionPayload {
  if (typeof window === "undefined") return {};
  try {
    const source_id = localStorage.getItem(NORYA_SOURCE_ID_KEY)?.trim();
    const country_id = localStorage.getItem(NORYA_COUNTRY_ID_KEY)?.trim();
    const variantRaw = localStorage.getItem(NORYA_VARIANT_TYPE_KEY)?.trim();
    const out: AcquisitionPayload = {};
    if (source_id) out.source_id = source_id;
    if (country_id) out.country_id = country_id;
    if (variantRaw) out.variant_type = normalizeVariantType(variantRaw);
    return out;
  } catch {
    return {};
  }
}

function fbqTrack(event: string, params?: Record<string, unknown>): void {
  const fbq = (
    typeof window !== "undefined"
      ? (window as unknown as { fbq?: (...args: unknown[]) => void }).fbq
      : undefined
  );
  if (typeof fbq === "function") {
    fbq("track", event, params ?? {});
  }
}

function ttqTrack(event: string, params?: Record<string, unknown>): void {
  const ttq = (
    typeof window !== "undefined"
      ? (window as unknown as { ttq?: { track?: (...args: unknown[]) => void } })
          .ttq
      : undefined
  );
  if (ttq && typeof ttq.track === "function") {
    ttq.track(event, params ?? {});
  }
}

function gtagEvent(
  eventName: string,
  params?: Record<string, unknown>,
): void {
  const gtag = (
    typeof window !== "undefined"
      ? (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag
      : undefined
  );
  if (typeof gtag === "function") {
    gtag("event", eventName, params ?? {});
  }
}

function insertAnalyticsEvent(params: {
  user_id: string;
  event_name:
    | "signup"
    | "purchase"
    | "paywall_view"
    | "checkout_started";
  source: string | null;
  value: number | null;
}): void {
  void (async () => {
    try {
      if (!supabase) {
        console.error("Supabase not initialized");
        return;
      }
      const { user_id, event_name, source, value } = params;
      console.log("TRACK EVENT:", {
        event_name,
        source,
        value,
      });
      const { data, error } = await supabase.from("analytics_events").insert({
        user_id,
        event_name: event_name ?? "unknown",
        source: source ?? "unknown",
        value: value ?? 0,
      });
      console.log("INSERT RESULT:", { data, error });
      if (error) console.error("analytics_events insert:", error);
    } catch (e) {
      console.error("analytics_events insert:", e);
    }
  })();
}

/** Once per user id: CompleteRegistration on fbq / ttq / gtag with utm_source. */
export function trackCompleteRegistrationOnce(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    const key = REG_TRACKED_PREFIX + userId;
    if (localStorage.getItem(key) === "1") return;
    const utm_source = getStoredUtmSource();
    const payload = utm_source ? { utm_source } : {};
    fbqTrack("CompleteRegistration", payload);
    ttqTrack("CompleteRegistration", payload);
    gtagEvent("complete_registration", payload);
    insertAnalyticsEvent({
      user_id: userId,
      event_name: "signup",
      source: getTrafficSourceForAnalytics(),
      value: null,
    });
    localStorage.setItem(key, "1");
  } catch {
    /* private mode */
  }
}

/** Purchase after Stripe success; includes utm_source when stored. */
export function trackPurchase(params: { plan: string }): void {
  if (typeof window === "undefined") return;
  const utm_source = getStoredUtmSource();
  const value = params.plan === "premium" ? 24.9 : 14.9;
  const base: Record<string, unknown> = {
    content_name: params.plan,
    content_type: "product",
    ...(utm_source ? { utm_source } : {}),
  };
  const transaction_id = `norya_${params.plan}_${Date.now()}`;
  fbqTrack("Purchase", { ...base, currency: "EUR", value });
  ttqTrack("CompletePayment", { ...base, currency: "EUR", value });
  gtagEvent("purchase", {
    ...base,
    transaction_id,
    currency: "EUR",
    value,
  });
  void (async () => {
    try {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user) return;
      insertAnalyticsEvent({
        user_id: user.id,
        event_name: "purchase",
        source: getTrafficSourceForAnalytics(),
        value,
      });
    } catch (e) {
      console.error("analytics_events purchase:", e);
    }
  })();
}

/** Paywall page view (authenticated); same source as other funnel events. */
export function trackPaywallView(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  insertAnalyticsEvent({
    user_id: userId,
    event_name: "paywall_view",
    source: getTrafficSourceForAnalytics(),
    value: null,
  });
}

/** Immediately before redirecting to Stripe Checkout. */
export function trackCheckoutStarted(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  insertAnalyticsEvent({
    user_id: userId,
    event_name: "checkout_started",
    source: getTrafficSourceForAnalytics(),
    value: null,
  });
}
