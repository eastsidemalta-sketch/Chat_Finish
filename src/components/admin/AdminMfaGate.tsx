"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { isAdminEmail } from "@/lib/admin-allowlist";
import { supabase } from "@/lib/supabase/client";

type Phase = "loading" | "enroll" | "challenge" | "ready" | "auth_error";

/**
 * Richiede sessione admin + livello AAL2 (magic link + TOTP Google Authenticator / compatibile).
 * @see https://supabase.com/docs/guides/auth/auth-mfa/totp
 */
export function AdminMfaGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("loading");
  const [mfaError, setMfaError] = useState<string | null>(null);

  const [enrollFactorId, setEnrollFactorId] = useState("");
  const [enrollQr, setEnrollQr] = useState("");
  const [enrollCode, setEnrollCode] = useState("");
  const [enrollBusy, setEnrollBusy] = useState(false);

  const [chalCode, setChalCode] = useState("");
  const [chalBusy, setChalBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setMfaError(null);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email || !isAdminEmail(user.email)) {
        router.replace("/ad2min3k/login");
        return;
      }

      const { data: aal, error: aalErr } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (cancelled) return;
      if (aalErr) {
        setMfaError(aalErr.message);
        setPhase("auth_error");
        return;
      }

      const { data: factorData, error: factorListErr } =
        await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      if (factorListErr) {
        setMfaError(factorListErr.message);
        setPhase("auth_error");
        return;
      }

      const hasVerifiedTotp = (factorData.totp?.length ?? 0) > 0;

      const cur = aal.currentLevel;
      const next = aal.nextLevel;

      // Completato: JWT a livello 2 (dopo MFA verificata in questa o sessioni precedenti)
      if (cur === "aal2" && next === "aal2") {
        setPhase("ready");
        return;
      }

      // Supabase: serve il secondo fattore se next è aal2 ma il JWT non è ancora aal2
      // (es. magic link = aal1 o claim assente; utente ha già TOTP registrato)
      if (hasVerifiedTotp && next === "aal2" && cur !== "aal2") {
        setPhase("challenge");
        return;
      }

      // Primo setup: nessun TOTP verificato → obbligo enroll (anche se cur/next sono null)
      if (!hasVerifiedTotp) {
        const { data, error } = await supabase.auth.mfa.enroll({
          factorType: "totp",
        });
        if (cancelled) return;
        if (error) {
          setMfaError(error.message);
          setPhase("auth_error");
          return;
        }
        setEnrollFactorId(data.id);
        setEnrollQr(data.totp.qr_code);
        setPhase("enroll");
        return;
      }

      setMfaError(
        "Stato autenticazione non riconosciuto. Esci e riprova con il magic link.",
      );
      setPhase("auth_error");
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleEnrollVerify() {
    if (!enrollFactorId || !enrollCode.trim()) return;
    setEnrollBusy(true);
    setMfaError(null);
    try {
      const challenge = await supabase.auth.mfa.challenge({
        factorId: enrollFactorId,
      });
      if (challenge.error) throw challenge.error;

      const verify = await supabase.auth.mfa.verify({
        factorId: enrollFactorId,
        challengeId: challenge.data.id,
        code: enrollCode.trim(),
      });
      if (verify.error) throw verify.error;

      await supabase.auth.refreshSession();
      const { data: aal } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel === "aal2" && aal?.nextLevel === "aal2") {
        setPhase("ready");
      } else {
        setMfaError("Sessione non aggiornata. Ricarica la pagina.");
      }
    } catch (e) {
      setMfaError(e instanceof Error ? e.message : "Verifica non riuscita");
    } finally {
      setEnrollBusy(false);
    }
  }

  async function handleChallengeVerify() {
    if (!chalCode.trim()) return;
    setChalBusy(true);
    setMfaError(null);
    try {
      const { data: factors, error: listErr } =
        await supabase.auth.mfa.listFactors();
      if (listErr) throw listErr;
      const totpFactor = factors.totp[0];
      if (!totpFactor) {
        throw new Error("Nessun fattore TOTP. Contatta il supporto.");
      }

      const challenge = await supabase.auth.mfa.challenge({
        factorId: totpFactor.id,
      });
      if (challenge.error) throw challenge.error;

      const verify = await supabase.auth.mfa.verify({
        factorId: totpFactor.id,
        challengeId: challenge.data.id,
        code: chalCode.trim(),
      });
      if (verify.error) throw verify.error;

      await supabase.auth.refreshSession();
      setPhase("ready");
    } catch (e) {
      setMfaError(e instanceof Error ? e.message : "Codice non valido");
    } finally {
      setChalBusy(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace("/ad2min3k/login");
  }

  const qrSrc =
    enrollQr.startsWith("data:") || enrollQr.startsWith("http")
      ? enrollQr
      : `data:image/svg+xml;utf-8,${encodeURIComponent(enrollQr)}`;

  if (phase === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-100">
        <p className="text-sm text-neutral-500">Verifica sicurezza…</p>
      </main>
    );
  }

  if (phase === "enroll") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-100 px-4">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
          <h1 className="text-lg font-semibold text-neutral-900">
            Configura autenticazione a due fattori
          </h1>
          <p className="mt-2 text-sm text-neutral-600">
            Scansiona il QR con Google Authenticator (o app compatibile TOTP),
            poi inserisci il codice a 6 cifre per attivare l’accesso alla
            dashboard.
          </p>
          {enrollQr ? (
            <div className="mt-6 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrSrc} alt="QR code TOTP" className="h-48 w-48" />
            </div>
          ) : null}
          <label className="mt-6 block text-sm font-medium text-neutral-700">
            Codice dall’app
          </label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={enrollCode}
            onChange={(e) => setEnrollCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            maxLength={8}
            className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm tracking-widest text-neutral-900 outline-none focus:ring-2 focus:ring-neutral-400/30"
          />
          {mfaError ? (
            <p className="mt-3 text-sm text-red-600" role="alert">
              {mfaError}
            </p>
          ) : null}
          <button
            type="button"
            disabled={enrollBusy || enrollCode.trim().length < 6}
            onClick={() => void handleEnrollVerify()}
            className="mt-4 w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {enrollBusy ? "Verifica…" : "Attiva 2FA e continua"}
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-4 w-full text-center text-xs text-neutral-500 underline"
          >
            Esci
          </button>
        </div>
      </main>
    );
  }

  if (phase === "auth_error") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-100 px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-red-800">{mfaError}</p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-6 text-sm text-neutral-600 underline"
          >
            Torna al login
          </button>
        </div>
      </main>
    );
  }

  if (phase === "challenge") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-100 px-4">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
          <h1 className="text-lg font-semibold text-neutral-900">
            Secondo fattore
          </h1>
          <p className="mt-2 text-sm text-neutral-600">
            Inserisci il codice a 6 cifre dall’app Authenticator.
          </p>
          <label className="mt-6 block text-sm font-medium text-neutral-700">
            Codice
          </label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={chalCode}
            onChange={(e) => setChalCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            maxLength={8}
            className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm tracking-widest text-neutral-900 outline-none focus:ring-2 focus:ring-neutral-400/30"
          />
          {mfaError ? (
            <p className="mt-3 text-sm text-red-600" role="alert">
              {mfaError}
            </p>
          ) : null}
          <button
            type="button"
            disabled={chalBusy || chalCode.trim().length < 6}
            onClick={() => void handleChallengeVerify()}
            className="mt-4 w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {chalBusy ? "Verifica…" : "Continua"}
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-4 w-full text-center text-xs text-neutral-500 underline"
          >
            Esci
          </button>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
