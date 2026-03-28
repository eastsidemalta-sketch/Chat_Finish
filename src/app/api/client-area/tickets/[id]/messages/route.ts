import { NextResponse } from "next/server";

import { getUserFromBearer } from "@/lib/client-area/auth-session";
import {
  sendTicketReplyToAdmin,
  sendTicketReplyToUser,
} from "@/lib/client-area/email/resend";
import { getClientAreaSupabaseAdmin } from "@/lib/client-area/supabase-service";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Params) {
  const auth = await getUserFromBearer(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: ticketId } = await context.params;
  if (!ticketId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let bodyText = "";
  try {
    const b = (await request.json()) as { body?: unknown };
    bodyText =
      typeof b.body === "string" && b.body.trim() ? b.body.trim() : "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!bodyText) {
    return NextResponse.json({ error: "body required" }, { status: 400 });
  }

  const staffToken = process.env.CLIENT_AREA_STAFF_TOKEN;
  const authStaff = request.headers.get("x-client-area-staff");
  const isStaff =
    staffToken &&
    authStaff === staffToken;

  try {
    const supabase = getClientAreaSupabaseAdmin();

    const { data: ticket, error: tErr } = await supabase
      .from("client_area_support_tickets")
      .select("id, user_id, status")
      .eq("id", ticketId)
      .maybeSingle();

    if (tErr || !ticket) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (!isStaff && ticket.user_id !== auth.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const authorId = isStaff ? auth.user.id : auth.user.id;
    const { data: msg, error: mErr } = await supabase
      .from("client_area_support_messages")
      .insert({
        ticket_id: ticketId,
        user_id: authorId,
        body: bodyText,
        is_staff: Boolean(isStaff),
      })
      .select("id")
      .single();

    if (mErr || !msg) {
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: 500 },
      );
    }

    await supabase
      .from("client_area_support_tickets")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", ticketId);

    if (isStaff) {
      const userEmail =
        (
          await supabase.auth.admin.getUserById(ticket.user_id)
        ).data.user?.email ?? "";
      if (userEmail) {
        void sendTicketReplyToUser({
          userEmail,
          ticketId,
          preview: bodyText,
        });
      }
    } else {
      void sendTicketReplyToAdmin({
        ticketId,
        userEmail: auth.user.email ?? "",
        preview: bodyText,
      });
    }

    return NextResponse.json({ success: true, id: msg.id });
  } catch {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
