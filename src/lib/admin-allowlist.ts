/** Email autorizzate all’area /ad2min3k (dashboard + config). */
export const ADMIN_EMAILS = ["eastside.malta@gmail.com"] as const;

export function isAdminEmail(email: string | null | undefined): boolean {
  const e = email?.trim().toLowerCase() ?? "";
  if (!e) return false;
  const admins = ADMIN_EMAILS.map((x) => String(x).trim().toLowerCase());
  return admins.includes(e);
}
