"use client";

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: "pkce",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

function fullRedirectUrl(path: string): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${p}`;
}

/** Google OAuth. Default redirect: `/chat`. Usa `/ad2min3k` per l’area admin. */
export async function signInWithGoogle(redirectToPath: string = "/chat") {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: fullRedirectUrl(redirectToPath),
    },
  });

  if (error) {
    console.error("OAuth error:", error);
    alert(error.message);
  }
}

export async function signInWithFacebook() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "facebook",
    options: {
      redirectTo: fullRedirectUrl("/chat"),
    },
  });

  if (error) {
    console.error("OAuth error:", error);
    alert(error.message);
  }
}

/**
 * Magic link email. Default redirect dopo click: `/chat`.
 * Per admin: `signInWithEmailMagicLink(email, "/ad2min3k")`.
 */
export async function signInWithEmailMagicLink(
  email: string,
  redirectToPath: string = "/chat",
) {
  const trimmed = email.trim();
  if (!trimmed) return;

  const { error } = await supabase.auth.signInWithOtp({
    email: trimmed,
    options: {
      emailRedirectTo: fullRedirectUrl(redirectToPath),
    },
  });

  if (error) {
    console.error("Magic link error:", error);
    alert(error.message);
  } else {
    const isAdminPath =
      redirectToPath === "/ad2min3k" ||
      redirectToPath.startsWith("/ad2min3k/");
    alert(
      isAdminPath
        ? "Controlla la posta: ti abbiamo inviato un link per accedere all'area admin."
        : "Revisa tu correo: te enviamos un enlace para entrar.",
    );
  }
}
