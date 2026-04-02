import type { AppLocale } from "@/lib/i18n/config";

/**
 * Se il modello risponde nella lingua sbagliata, scartiamo e usiamo il fallback dizionario.
 */
export function introWelcomeReplyMatchesLocale(
  text: string,
  locale: AppLocale,
): boolean {
  const t = text.trim();
  if (t.length < 24) return true;

  if (locale === "it") {
    const itHits = (
      t.match(
        /\b(il|la|lo|gli|le|un|una|che|per|come|sono|questo|ciao|nome|chiam|tuoi|qui|qualcosa|questa|conversazione)\b/gi,
      ) ?? []
    ).length;
    const enHits = (
      t.match(
        /\b(the|you|your|here|welcome|name|what|how|that|this|something|brought|space)\b/gi,
      ) ?? []
    ).length;
    if (enHits >= 3 && itHits < 2) return false;
    const head = t.slice(0, 160);
    if (/\b(the|you|your)\b/i.test(head) && itHits < 2) return false;
    return true;
  }

  if (locale === "es") {
    const esHits = (t.match(/\b(el|la|los|las|que|como|aquí|nombre|llam)\b/gi) ?? []).length;
    const enHits = (t.match(/\b(the|you|your|here|welcome|name)\b/gi) ?? []).length;
    if (enHits >= 3 && esHits < 2) return false;
    return true;
  }

  return true;
}
