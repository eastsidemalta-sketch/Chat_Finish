/** Escape string for use in RegExp constructor */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** After normalisation, shorter text is treated as invalid (use fallback copy). */
export const POST_NAME_ACK_MIN_REPLY_CHARS = 8;

/** Trim only; the reply should keep the user's first name when the model includes it. */
export function normalizePostNameAckReply(reply: string): string {
  return reply.trim().replace(/\n{3,}/g, "\n\n");
}

/** True if the first name appears at least once as a whole word (Unicode-aware). */
export function postNameAckContainsFirstName(
  reply: string,
  firstName: string,
): boolean {
  const n = firstName.trim();
  if (!n) return false;
  return new RegExp(
    `(?<![\\p{L}\\p{N}_])${escapeRegExp(n)}(?![\\p{L}\\p{N}_])`,
    "iu",
  ).test(reply);
}

/**
 * True if the reply misuses the client's first name as a third party (partner, etc.),
 * e.g. Italian «legame con Andrea» when Andrea is the person writing.
 * Pattern stretti per evitare falsi positivi su vocativi (“Andrea, …”).
 */
export function postNameAckMisusesClientNameAsThirdParty(
  reply: string,
  firstName: string,
): boolean {
  const n = firstName.trim();
  if (n.length < 2) return false;
  const esc = escapeRegExp(n);

  if (new RegExp(`\\b(con|tra)\\s+${esc}\\b`, "iu").test(reply)) return true;

  if (
    new RegExp(
      `\\b(bond|connection|relationship|link|tie|ties)\\s+with\\s+${esc}\\b`,
      "iu",
    ).test(reply)
  ) {
    return true;
  }

  if (new RegExp(`senti\\s+con\\s+${esc}`, "iu").test(reply)) return true;
  if (new RegExp(`legame[^.!?]{0,80}\\bcon\\s+${esc}\\b`, "iu").test(reply))
    return true;
  if (new RegExp(`connessione[^.!?]{0,80}\\bcon\\s+${esc}\\b`, "iu").test(reply))
    return true;

  return false;
}
