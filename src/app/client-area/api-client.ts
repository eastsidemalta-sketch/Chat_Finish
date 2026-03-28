import { supabase } from "@/lib/supabase/client";

export async function getClientAreaAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * Chiamate alle API `/api/billing/*` e `/api/client-area/*` con sessione Supabase.
 */
export async function clientAreaFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const token = await getClientAreaAccessToken();
  if (!token) {
    throw new Error("Non autenticato");
  }
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (
    init?.body != null &&
    typeof init.body === "string" &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(path, { ...init, headers });
}
