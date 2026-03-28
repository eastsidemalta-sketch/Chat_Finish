/**
 * Logging strutturato per moduli client-area (opzionale; non sostituisce il logging esistente).
 */

export type ClientAreaLogScope = "webhook" | "billing" | "ticket" | "general";

function format(
  level: "info" | "error",
  scope: ClientAreaLogScope,
  message: string,
  meta?: Record<string, unknown>,
): string {
  const payload = {
    level,
    scope: `client-area:${scope}`,
    message,
    ...meta,
    t: new Date().toISOString(),
  };
  return JSON.stringify(payload);
}

export function logInfo(
  scope: ClientAreaLogScope,
  message: string,
  meta?: Record<string, unknown>,
): void {
  console.info(format("info", scope, message, meta));
}

export function logError(
  scope: ClientAreaLogScope,
  message: string,
  meta?: Record<string, unknown>,
): void {
  console.error(format("error", scope, message, meta));
}
