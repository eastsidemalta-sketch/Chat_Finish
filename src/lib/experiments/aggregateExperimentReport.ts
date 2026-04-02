import { normalizeVariantType } from "@/lib/experiments/assignVariant";

export const EXPERIMENT_PLACEHOLDER = "—";

export type ExperimentUserRow = {
  id: string;
  variant_type: string | null;
  source_id: string | null;
  country_id: string | null;
};

export type ExperimentEventRow = {
  user_id: string | null;
  event_name: string | null;
};

export type ExperimentReportRow = {
  country_id: string;
  source_id: string;
  variant_type: string;
  cohort_users: number;
  paywall_users: number;
  purchase_users: number;
  /** purchase / cohort * 100 */
  purchase_rate_pct: number | null;
  /** purchase / paywall * 100 (se paywall > 0) */
  paywall_to_purchase_pct: number | null;
};

function cellKey(country: string, source: string, variant: string): string {
  return JSON.stringify([country, source, variant]);
}

/**
 * Cohort = utenti con quel country_id × source_id × variant_type sul profilo.
 * Paywall / purchase = utenti in cohort con almeno un evento nel periodo selezionato.
 */
export function buildExperimentReport(
  users: ExperimentUserRow[],
  events: ExperimentEventRow[],
): ExperimentReportRow[] {
  const userMap = new Map<
    string,
    { country_id: string; source_id: string; variant_type: string }
  >();
  for (const u of users) {
    userMap.set(u.id, {
      country_id: u.country_id?.trim() || EXPERIMENT_PLACEHOLDER,
      source_id: u.source_id?.trim() || EXPERIMENT_PLACEHOLDER,
      variant_type: normalizeVariantType(u.variant_type),
    });
  }

  const paywallUsers = new Set<string>();
  const purchaseUsers = new Set<string>();
  for (const e of events) {
    if (!e.user_id) continue;
    if (e.event_name === "paywall_view") paywallUsers.add(e.user_id);
    if (e.event_name === "purchase") purchaseUsers.add(e.user_id);
  }

  const cells = new Map<
    string,
    {
      cohort: Set<string>;
      paywall: Set<string>;
      purchase: Set<string>;
    }
  >();

  function touch(
    country: string,
    source: string,
    variant: string,
  ): {
    cohort: Set<string>;
    paywall: Set<string>;
    purchase: Set<string>;
  } {
    const k = cellKey(country, source, variant);
    let c = cells.get(k);
    if (!c) {
      c = {
        cohort: new Set(),
        paywall: new Set(),
        purchase: new Set(),
      };
      cells.set(k, c);
    }
    return c;
  }

  for (const [uid, meta] of userMap) {
    touch(meta.country_id, meta.source_id, meta.variant_type).cohort.add(uid);
  }

  for (const uid of paywallUsers) {
    const u = userMap.get(uid);
    if (!u) continue;
    touch(u.country_id, u.source_id, u.variant_type).paywall.add(uid);
  }
  for (const uid of purchaseUsers) {
    const u = userMap.get(uid);
    if (!u) continue;
    touch(u.country_id, u.source_id, u.variant_type).purchase.add(uid);
  }

  const rows: ExperimentReportRow[] = [];
  for (const [k, v] of cells) {
    const [country_id, source_id, variant_type] = JSON.parse(k) as [
      string,
      string,
      string,
    ];
    const cohort = v.cohort.size;
    const pw = v.paywall.size;
    const pu = v.purchase.size;
    rows.push({
      country_id,
      source_id,
      variant_type,
      cohort_users: cohort,
      paywall_users: pw,
      purchase_users: pu,
      purchase_rate_pct:
        cohort > 0 ? Math.round((pu / cohort) * 10000) / 100 : null,
      paywall_to_purchase_pct:
        pw > 0 ? Math.round((pu / pw) * 10000) / 100 : null,
    });
  }

  rows.sort((a, b) => {
    const c = a.country_id.localeCompare(b.country_id);
    if (c !== 0) return c;
    const s = a.source_id.localeCompare(b.source_id);
    if (s !== 0) return s;
    return a.variant_type.localeCompare(b.variant_type);
  });

  return rows;
}

export type SegmentWinner = {
  country_id: string;
  source_id: string;
  default_variant_type: string;
  purchase_rate_pct: number;
  cohort_users: number;
};

/**
 * Sceglie per ogni (country, source) la variant con purchase_rate più alta tra le celle con cohort ≥ minCohort.
 */
export function computeSegmentWinners(
  rows: ExperimentReportRow[],
  minCohort: number,
): SegmentWinner[] {
  const bySeg = new Map<string, ExperimentReportRow[]>();
  for (const r of rows) {
    if (
      r.country_id === EXPERIMENT_PLACEHOLDER ||
      r.source_id === EXPERIMENT_PLACEHOLDER
    ) {
      continue;
    }
    const k = JSON.stringify([r.country_id, r.source_id]);
    const arr = bySeg.get(k) ?? [];
    arr.push(r);
    bySeg.set(k, arr);
  }

  const winners: SegmentWinner[] = [];
  for (const [, variants] of bySeg) {
    let best: ExperimentReportRow | null = null;
    let bestRate = -1;
    for (const v of variants) {
      if (v.cohort_users < minCohort) continue;
      const rate =
        v.cohort_users > 0 ? v.purchase_users / v.cohort_users : 0;
      if (
        rate > bestRate ||
        (rate === bestRate &&
          best &&
          v.variant_type.localeCompare(best.variant_type) < 0)
      ) {
        bestRate = rate;
        best = v;
      }
    }
    if (best && best.cohort_users >= minCohort) {
      winners.push({
        country_id: best.country_id,
        source_id: best.source_id,
        default_variant_type: best.variant_type,
        purchase_rate_pct:
          best.purchase_rate_pct ??
          (best.cohort_users > 0
            ? Math.round(
                (best.purchase_users / best.cohort_users) * 10000,
              ) / 100
            : 0),
        cohort_users: best.cohort_users,
      });
    }
  }
  winners.sort((a, b) => {
    const c = a.country_id.localeCompare(b.country_id);
    if (c !== 0) return c;
    return a.source_id.localeCompare(b.source_id);
  });
  return winners;
}
