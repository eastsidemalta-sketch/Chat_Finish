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

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${typeof window !== "undefined" ? window.location.origin : ""}/chat`,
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
      redirectTo: `${typeof window !== "undefined" ? window.location.origin : ""}/chat`,
    },
  });

  if (error) {
    console.error("OAuth error:", error);
    alert(error.message);
  }
}

export async function signInWithEmailMagicLink(email: string) {
  const trimmed = email.trim();
  if (!trimmed) return;

  const { error } = await supabase.auth.signInWithOtp({
    email: trimmed,
    options: {
      emailRedirectTo: `${typeof window !== "undefined" ? window.location.origin : ""}/chat`,
    },
  });

  if (error) {
    console.error("Magic link error:", error);
    alert(error.message);
  } else {
    alert("Revisa tu correo: te enviamos un enlace para entrar.");
  }
}
