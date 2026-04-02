"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  signInWithEmailMagicLink,
  signInWithFacebook,
  signInWithGoogle,
  supabase,
} from "@/lib/supabase/client";
import {
  captureAcquisitionFromSearch,
  captureUtmFromSearch,
  trackCompleteRegistrationOnce,
} from "@/lib/tracking";
import { useLocale } from "@/contexts/locale-context";
import { tHome } from "@/lib/i18n/dictionaries";

export default function Home() {
  const { locale } = useLocale();
  const [chatHref, setChatHref] = useState("/chat");
  const [checkingSession, setCheckingSession] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [emailExpanded, setEmailExpanded] = useState(false);
  const [email, setEmail] = useState("");

  useEffect(() => {
    captureUtmFromSearch();
    captureAcquisitionFromSearch();
    const q = typeof window !== "undefined" ? window.location.search : "";
    setChatHref(q ? `/chat${q}` : "/chat");
  }, []);

  useEffect(() => {
    const checkSession = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user) {
          trackCompleteRegistrationOnce(session.user.id);
          window.location.href = `/chat${window.location.search}`;
        }
      } finally {
        setCheckingSession(false);
      }
    };

    void checkSession();
  }, []);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAuthModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [authModalOpen]);

  if (checkingSession) {
    return null;
  }

  return (
    <main className="flex min-h-screen flex-col bg-[#F7F7F8] px-6">
      <header className="flex w-full justify-end pt-6">
        <button
          type="button"
          onClick={() => {
            setAuthModalOpen(true);
            setEmailExpanded(false);
            setEmail("");
          }}
          className="text-sm text-neutral-700 opacity-70 transition hover:opacity-100"
        >
          {tHome(locale, "acceder")}
        </button>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center">
        <h1 className="mb-8 text-5xl font-semibold tracking-tight text-black sm:text-6xl">
          NORYA<span className="text-gray-400">.ai</span>
        </h1>

        <div className="flex w-full max-w-md flex-col gap-6 rounded-2xl bg-white px-6 py-8 text-center shadow-[0_10px_40px_rgba(0,0,0,0.08)]">
          <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-2xl ring-1 ring-neutral-200">
            <Image
              src="/maga.jpg"
              alt=""
              fill
              className="object-cover"
              priority
            />
          </div>

          <h2 className="text-3xl font-semibold text-neutral-900">
            {tHome(locale, "heroTitle")}
          </h2>

          <p className="text-neutral-600">
            {tHome(locale, "heroLead")}
          </p>

          <div className="flex flex-col items-center gap-2">
            <Link
              href={chatHref}
              className="rounded-full bg-neutral-800 px-8 py-3.5 text-base font-semibold text-white shadow-lg"
            >
              {tHome(locale, "ctaPrimary")}
            </Link>
            <p className="max-w-xs text-sm text-neutral-500">
              {tHome(locale, "ctaHint")}
            </p>
          </div>
        </div>
      </div>

      {authModalOpen ? (
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6 backdrop-blur-sm"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            className="w-full max-w-md rounded-2xl border border-neutral-200/80 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2
                id="auth-modal-title"
                className="text-lg font-semibold text-neutral-900"
              >
                {tHome(locale, "modalTitle")}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="rounded-lg px-2 py-1 text-sm text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-800"
                aria-label={tHome(locale, "modalClose")}
              >
                ✕
              </button>
            </div>

            <p className="mb-5 text-sm text-neutral-600">
              {tHome(locale, "modalLead")}
            </p>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-black font-medium text-white"
              >
                <img
                  src="/google-icon.svg"
                  alt=""
                  className="h-5 w-5"
                  width={20}
                  height={20}
                />
                {tHome(locale, "continueGoogle")}
              </button>

              <button
                type="button"
                onClick={() => void signInWithFacebook()}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-black font-medium text-white"
              >
                <img
                  src="/facebook-icon.svg"
                  alt=""
                  className="h-5 w-5"
                  width={20}
                  height={20}
                />
                {tHome(locale, "continueFacebook")}
              </button>

              {!emailExpanded ? (
                <button
                  type="button"
                  onClick={() => setEmailExpanded(true)}
                  className="flex h-12 w-full items-center justify-center rounded-xl border border-neutral-300 bg-white font-medium text-neutral-900 transition hover:bg-neutral-50"
                >
                  {tHome(locale, "continueEmail")}
                </button>
              ) : (
                <div className="flex flex-col gap-2 rounded-xl border border-neutral-200 bg-neutral-50/80 p-3">
                  <label className="text-left text-xs font-medium text-neutral-600">
                    {tHome(locale, "emailLabel")}
                  </label>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={tHome(locale, "emailPlaceholder")}
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 outline-none ring-neutral-400/20 focus:ring-2"
                  />
                  <button
                    type="button"
                    onClick={() => void signInWithEmailMagicLink(email)}
                    disabled={!email.trim()}
                    className="mt-1 h-11 rounded-lg bg-neutral-900 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {tHome(locale, "magicLink")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
