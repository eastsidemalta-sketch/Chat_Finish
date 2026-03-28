import { createClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";

/**
 * Utente da Bearer token (stesso pattern di altre API admin del progetto).
 */
export async function getUserFromBearer(
  request: Request,
): Promise<{ user: User } | { error: string; status: number }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return { error: "Server misconfiguration", status: 500 };
  }
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return { error: "Unauthorized", status: 401 };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return { error: "Unauthorized", status: 401 };
  }
  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user) {
    return { error: "Unauthorized", status: 401 };
  }
  return { user };
}
