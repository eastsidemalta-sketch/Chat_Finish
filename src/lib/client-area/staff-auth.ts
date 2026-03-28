import type { User } from "@supabase/supabase-js";

import { getClientAreaSupabaseAdmin } from "./supabase-service";

function staffEmailWhitelist(): Set<string> {
  const raw = process.env.CLIENT_AREA_STAFF_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Verifica se l'utente è considerato staff per i flussi futuri (whitelist env e/o tabella).
 * Non sostituisce `CLIENT_AREA_STAFF_TOKEN` sugli endpoint esistenti.
 */
export async function isStaffUser(user: User): Promise<boolean> {
  const email = user.email?.toLowerCase();
  if (email && staffEmailWhitelist().has(email)) {
    return true;
  }

  const supabase = getClientAreaSupabaseAdmin();
  const { data, error } = await supabase
    .from("client_area_staff")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) return false;
  return Boolean(data?.user_id);
}
