"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";

import { supabase } from "@/lib/supabase/client";
import { trackCheckoutStarted, trackPaywallView } from "@/lib/tracking";

const PRICE_CAMINO_INTERIOR =
  process.env.NEXT_PUBLIC_STRIPE_PRICE_CAMINO_INTERIOR ?? "price_xxx_camino_interior";
const PRICE_VISION_PROFUNDA =
  process.env.NEXT_PUBLIC_STRIPE_PRICE_VISION_PROFUNDA ?? "price_xxx_vision_profunda";

async function startStripeCheckout(userId: string, priceId: string) {
  trackCheckoutStarted(userId);
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token ?? null;
  const res = await fetch("/api/stripe/checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ priceId }),
  });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    console.error(data.error ?? "Checkout failed");
    return;
  }
  window.location.href = data.url;
}

export default function PaywallPage() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<{ id: string } | null>(null);
  const [basicUpsellOpen, setBasicUpsellOpen] = useState(false);
  const upsellTitleId = useId();

  const closeBasicUpsell = useCallback(() => setBasicUpsellOpen(false), []);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ? { id: session.user.id } : null);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    trackPaywallView(user.id);
  }, [user?.id]);

  useEffect(() => {
    if (!basicUpsellOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeBasicUpsell();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [basicUpsellOpen, closeBasicUpsell]);

  if (!authReady) {
    return (
      <main className="min-h-screen bg-[#0c0c0e] px-4 py-12 text-neutral-100" />
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#0c0c0e] px-4 py-12 text-center text-neutral-100">
        <p className="max-w-md text-lg text-neutral-200">
          Para continuar, necesitas acceder primero
        </p>
        <Link
          href="/"
          className="mt-6 rounded-xl border border-white/15 bg-white/[0.06] px-6 py-3 text-sm font-medium text-white transition hover:bg-white/[0.1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/30"
        >
          Ir al inicio
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0c0c0e] px-4 py-12 text-neutral-100">
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center">
        <header className="mb-10 max-w-xl text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Elige cómo quieres acompañar tu lectura
          </h1>
          <p className="mt-3 text-sm text-neutral-400">
            Dos formas de profundizar, con calma y claridad.
          </p>
        </header>

        <div className="grid w-full gap-6 md:grid-cols-2 md:gap-8 md:items-stretch">
          {/* Plan 1 */}
          <article
            className="flex flex-col rounded-2xl border border-white/10 bg-neutral-900/40 p-6 shadow-lg ring-1 ring-white/5 sm:p-8"
            aria-labelledby="plan-camino-title"
          >
            <div className="mb-4 text-3xl" aria-hidden>
              🌿
            </div>
            <h2
              id="plan-camino-title"
              className="text-xl font-semibold text-white sm:text-2xl"
            >
              Camino Interior
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-neutral-300">
              Un espacio para comenzar a escuchar lo que se mueve dentro de ti…
            </p>
            <ul className="mt-6 flex flex-1 flex-col gap-3 text-sm text-neutral-200">
              <li className="flex gap-2">
                <span className="text-emerald-400/90">•</span>
                <span>1 carta por lectura</span>
              </li>
              <li className="flex gap-2">
                <span className="text-emerald-400/90">•</span>
                <span>Conversación guiada</span>
              </li>
              <li className="flex gap-2">
                <span className="text-emerald-400/90">•</span>
                <span>Interpretación emocional</span>
              </li>
              <li className="flex gap-2">
                <span className="text-emerald-400/90">•</span>
                <span>Evolución progresiva</span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setBasicUpsellOpen(true)}
              className="mt-8 w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-sm font-medium text-white transition hover:bg-white/[0.1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/30"
            >
              Comenzar suavemente
            </button>
          </article>

          {/* Plan 2 — highlighted */}
          <article
            className="relative flex flex-col rounded-2xl border border-violet-400/35 bg-gradient-to-b from-violet-950/50 to-neutral-950/80 p-6 shadow-[0_0_40px_-8px_rgba(139,92,246,0.35)] ring-2 ring-violet-500/40 sm:p-8"
            aria-labelledby="plan-vision-title"
          >
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-violet-500 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-md">
              Más elegido
            </span>
            <div className="mb-4 mt-2 text-3xl" aria-hidden>
              🔮
            </div>
            <h2
              id="plan-vision-title"
              className="text-xl font-semibold text-white sm:text-2xl"
            >
              Visión Profunda
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-neutral-200">
              Para cuando sientes que hay algo más…
            </p>
            <ul className="mt-6 flex flex-1 flex-col gap-3 text-sm text-neutral-100">
              <li className="flex gap-2">
                <span className="text-violet-300">•</span>
                <span>Hasta 3 cartas por lectura</span>
              </li>
              <li className="flex gap-2">
                <span className="text-violet-300">•</span>
                <span>Revelación progresiva en el tiempo</span>
              </li>
              <li className="flex gap-2">
                <span className="text-violet-300">•</span>
                <span>Interpretación más profunda</span>
              </li>
              <li className="flex gap-2">
                <span className="text-violet-300">•</span>
                <span>Mayor conexión emocional</span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => void startStripeCheckout(user.id, PRICE_VISION_PROFUNDA)}
              className="mt-8 w-full rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:from-violet-500 hover:to-violet-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
            >
              Profundizar ahora ✨
            </button>
          </article>
        </div>
      </div>

      {basicUpsellOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="presentation"
        >
          <button
            type="button"
            aria-label="Cerrar"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm transition"
            onClick={closeBasicUpsell}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={upsellTitleId}
            className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-neutral-900/95 p-6 shadow-2xl shadow-black/50 ring-1 ring-white/10 sm:p-8"
          >
            <h2 id={upsellTitleId} className="sr-only">
              Antes de continuar
            </h2>
            <div className="space-y-5 text-sm leading-relaxed text-neutral-200">
              <p className="text-neutral-100">
                Antes de continuar…
                <br />
                Siento que hay una forma más profunda de mirar esto…
                <br />
                como si algo aún no se ha revelado completamente
              </p>
              <p className="text-neutral-300">
                Con una sola carta, ves una parte
                <br />
                <br />
                Con una lectura más profunda…
                <br />
                puedes ver el conjunto
              </p>
            </div>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  closeBasicUpsell();
                  void startStripeCheckout(user.id, PRICE_CAMINO_INTERIOR);
                }}
                className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-sm font-medium text-white transition hover:bg-white/[0.1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/30 sm:w-auto"
              >
                Continuar como estás
              </button>
              <button
                type="button"
                onClick={() => {
                  closeBasicUpsell();
                  void startStripeCheckout(user.id, PRICE_VISION_PROFUNDA);
                }}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:from-violet-500 hover:to-violet-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 sm:w-auto"
              >
                Ver más profundamente ✨
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
