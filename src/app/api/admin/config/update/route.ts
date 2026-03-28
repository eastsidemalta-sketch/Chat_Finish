import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      return NextResponse.json(
        { error: "Server misconfiguration" },
        { status: 500 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("key" in body) ||
      !("value" in body) ||
      typeof (body as { key: unknown }).key !== "string" ||
      typeof (body as { value: unknown }).value !== "string"
    ) {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }

    const key = (body as { key: string }).key.trim();
    const value = (body as { value: string }).value;

    if (!key) {
      return NextResponse.json({ error: "Invalid key" }, { status: 400 });
    }

    const supabase = createClient(url, serviceKey);
    const { error } = await supabase.from("app_config").upsert(
      {
        key,
        value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    );

    if (error) {
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
