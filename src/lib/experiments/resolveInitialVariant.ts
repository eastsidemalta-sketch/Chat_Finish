import { randomInt } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  FUNNEL_VARIANTS,
  normalizeVariantType,
  type FunnelVariant,
} from "@/lib/experiments/assignVariant";

/** Primi N utenti globali: variant random tra FUNNEL_VARIANTS (esplorazione). */
export const DEFAULT_EXPLORATION_USER_CAP = 2000;

export function getExplorationUserCap(): number {
  const raw = process.env.EXPERIMENT_EXPLORATION_USER_CAP;
  if (raw === undefined || raw === "") return DEFAULT_EXPLORATION_USER_CAP;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_EXPLORATION_USER_CAP;
}

/**
 * Assegna variant al primo touch se non c'è override esplicito in query/body.
 * 1) variant_type in URL/body → sempre rispettato
 * 2) tabella experiment_segment_defaults per country × source → default vincente
 * 3) se utenti totali < cap esplorazione → random tra FUNNEL_VARIANTS
 * 4) altrimenti balanced
 */
export async function resolveInitialVariant(
  supabase: SupabaseClient,
  opts: {
    explicit?: string | null;
    country_id?: string | null;
    source_id?: string | null;
  },
): Promise<FunnelVariant> {
  if (opts.explicit?.trim()) {
    return normalizeVariantType(opts.explicit);
  }
  const cid = opts.country_id?.trim() ?? "";
  const sid = opts.source_id?.trim() ?? "";
  if (cid && sid) {
    try {
      const { data, error } = await supabase
        .from("experiment_segment_defaults")
        .select("default_variant_type")
        .eq("country_id", cid)
        .eq("source_id", sid)
        .maybeSingle();
      if (!error && data?.default_variant_type) {
        return normalizeVariantType(data.default_variant_type);
      }
    } catch {
      /* tabella assente o errore rete */
    }
  }

  try {
    const { count, error } = await supabase
      .from("users")
      .select("*", { count: "exact", head: true });
    if (!error && (count ?? 0) < getExplorationUserCap()) {
      return FUNNEL_VARIANTS[randomInt(0, FUNNEL_VARIANTS.length)];
    }
  } catch {
    /* ignore */
  }
  return "balanced";
}
