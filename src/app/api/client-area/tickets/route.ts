import { NextResponse } from "next/server";

import { getUserFromBearer } from "@/lib/client-area/auth-session";
import { sendNewTicketEmail } from "@/lib/client-area/email/resend";
import { getClientAreaSupabaseAdmin } from "@/lib/client-area/supabase-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await getUserFromBearer(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const supabase = getClientAreaSupabaseAdmin();
    const { data, error } = await supabase
      .from("client_area_support_tickets")
      .select("id, subject, status, created_at, updated_at")
      .eq("user_id", auth.user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: 500 },
      );
    }
    return NextResponse.json({ tickets: data ?? [] });
  } catch {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await getUserFromBearer(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let subject = "";
  try {
    const b = (await request.json()) as { subject?: unknown };
    subject =
      typeof b.subject === "string" && b.subject.trim() ? b.subject.trim() : "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!subject) {
    return NextResponse.json({ error: "subject required" }, { status: 400 });
  }

  try {
    const supabase = getClientAreaSupabaseAdmin();
    const { data, error } = await supabase
      .from("client_area_support_tickets")
      .insert({
        user_id: auth.user.id,
        subject,
        status: "open",
      })
      .select("id")
      .single();

    if (error || !data?.id) {
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: 500 },
      );
    }

    void sendNewTicketEmail({
      ticketId: data.id,
      subject,
      userEmail: auth.user.email ?? "",
    });

    return NextResponse.json({ success: true, id: data.id });
  } catch {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
