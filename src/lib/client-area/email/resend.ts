/**
 * Email via API Resend (fetch HTTP, nessuna dipendenza npm aggiuntiva).
 * Variabili: RESEND_API_KEY, CLIENT_AREA_ADMIN_EMAIL, NEXT_PUBLIC_APP_URL (opzionale)
 */

const RESEND_API = "https://api.resend.com/emails";

async function sendResend(payload: {
  from: string;
  to: string[];
  subject: string;
  html: string;
}): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("[client-area email] RESEND_API_KEY missing, skip send");
    return { ok: false, error: "RESEND_API_KEY missing" };
  }
  try {
    const res = await fetch(RESEND_API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: payload.from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      return { ok: false, error: t || res.statusText };
    }
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "send failed",
    };
  }
}

function defaultFrom(): string {
  return process.env.RESEND_FROM_EMAIL ?? "Norya <onboarding@resend.dev>";
}

export async function sendNewTicketEmail(params: {
  ticketId: string;
  subject: string;
  userEmail: string;
}): Promise<{ ok: boolean; error?: string }> {
  const admin = process.env.CLIENT_AREA_ADMIN_EMAIL;
  if (!admin) {
    return { ok: false, error: "CLIENT_AREA_ADMIN_EMAIL missing" };
  }
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "";
  return sendResend({
    from: defaultFrom(),
    to: [admin],
    subject: `[Ticket] ${params.subject}`,
    html: `<p>Nuovo ticket</p><p>ID: ${params.ticketId}</p><p>Da: ${params.userEmail}</p><p>${base}/client-area/tickets/${params.ticketId}</p>`,
  });
}

export async function sendTicketReplyToUser(params: {
  userEmail: string;
  ticketId: string;
  preview: string;
}): Promise<{ ok: boolean; error?: string }> {
  return sendResend({
    from: defaultFrom(),
    to: [params.userEmail],
    subject: `Risposta al ticket ${params.ticketId}`,
    html: `<p>Hai ricevuto una risposta sul ticket.</p><p>${params.preview.slice(0, 500)}</p>`,
  });
}

export async function sendTicketReplyToAdmin(params: {
  ticketId: string;
  userEmail: string;
  preview: string;
}): Promise<{ ok: boolean; error?: string }> {
  const admin = process.env.CLIENT_AREA_ADMIN_EMAIL;
  if (!admin) {
    return { ok: false, error: "CLIENT_AREA_ADMIN_EMAIL missing" };
  }
  return sendResend({
    from: defaultFrom(),
    to: [admin],
    subject: `[Ticket ${params.ticketId}] Nuovo messaggio da ${params.userEmail}`,
    html: `<p>Messaggio utente</p><p>${params.preview.slice(0, 500)}</p>`,
  });
}
