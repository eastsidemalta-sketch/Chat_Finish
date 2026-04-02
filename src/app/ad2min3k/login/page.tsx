"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { isAdminEmail } from "@/lib/admin-allowlist";
import { signInWithEmailMagicLink, supabase } from "@/lib/supabase/client";

const ADMIN_REDIRECT = "/ad2min3k";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [wrongAccount, setWrongAccount] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getUser();
      const u = data.user;
      if (u?.email && isAdminEmail(u.email)) {
        router.replace(ADMIN_REDIRECT);
        return;
      }
      if (u?.email && !isAdminEmail(u.email)) {
        setWrongAccount(true);
      }
      setChecking(false);
    })();
  }, [router]);

  async function handleMagicLink() {
    if (!email.trim()) return;
    setBusy(true);
    try {
      await signInWithEmailMagicLink(email.trim(), ADMIN_REDIRECT);
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.refresh();
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-100">
        <p className="text-sm text-neutral-500">Caricamento…</p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-100 px-4">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-xl font-semibold text-neutral-900">
          Accesso dashboard
        </h1>
        <p className="mt-2 text-center text-sm text-neutral-600">
          Accesso solo con <strong>magic link</strong> email. Dopo il primo
          accesso ti chiederemo di configurare <strong>Google Authenticator</strong>{" "}
          (2FA).
        </p>

        {wrongAccount ? (
          <p
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-sm text-red-800"
            role="alert"
          >
            Questo account non ha accesso alla dashboard. Usa{" "}
            <span className="font-medium">Esci</span> e accedi con un account
            autorizzato.
          </p>
        ) : null}

        <div className="mt-8 flex flex-col gap-2">
          <label htmlFor="admin-email" className="text-sm font-medium text-neutral-700">
            Email
          </label>
          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="nome@esempio.com"
            className="rounded-lg border border-neutral-200 px-3 py-2.5 text-sm text-neutral-900 outline-none ring-neutral-400/20 focus:ring-2"
          />
          <button
            type="button"
            disabled={busy || !email.trim()}
            onClick={() => void handleMagicLink()}
            className="mt-2 h-11 rounded-lg border border-neutral-300 bg-white text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Invia link di accesso
          </button>
        </div>

        <p className="mt-8 text-center text-xs text-neutral-500">
          Dopo il login, se l’account non è autorizzato verrai reindirizzato qui.
        </p>

        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="text-xs text-neutral-500 underline hover:text-neutral-800"
          >
            Esci da questo account
          </button>
        </div>
      </div>
    </main>
  );
}
