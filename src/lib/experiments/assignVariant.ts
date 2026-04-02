export const FUNNEL_VARIANTS = [
  "balanced",
  "aggressive",
  "soft",
  "high_tension",
  "analytical",
] as const;

export type FunnelVariant = (typeof FUNNEL_VARIANTS)[number];

export function normalizeVariantType(
  raw: string | null | undefined,
): FunnelVariant {
  const s = raw?.trim().toLowerCase().replace(/-/g, "_");
  if (s === "hard") {
    return "balanced";
  }
  if (
    s === "aggressive" ||
    s === "soft" ||
    s === "balanced" ||
    s === "high_tension" ||
    s === "analytical"
  ) {
    return s;
  }
  return "balanced";
}
