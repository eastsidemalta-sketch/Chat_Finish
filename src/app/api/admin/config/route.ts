import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET() {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    console.log("URL:", url);
    console.log("SERVICE KEY EXISTS:", !!serviceKey);
    if (!url || !serviceKey) {
      return NextResponse.json(
        { error: "Server misconfiguration" },
        { status: 500 },
      );
    }

    const supabase = createClient(url, serviceKey);
    const { data, error } = await supabase.from("app_config").select("key, value");

    console.log("SUPABASE DATA:", data);
    console.log("SUPABASE ERROR:", error);

    if (error) {
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: 500 },
      );
    }

    const map = new Map<string, string>();
    for (const row of data ?? []) {
      const r = row as { key?: string; value?: string | null };
      const k = r.key ?? "";
      const v = r.value;
      map.set(k, typeof v === "string" ? v : "");
    }

    const body: {
      meta_pixel_id: string;
      tiktok_pixel_id: string;
      google_ads_id: string;
    } = {
      meta_pixel_id: map.get("meta_pixel_id") ?? "",
      tiktok_pixel_id: map.get("tiktok_pixel_id") ?? "",
      google_ads_id: map.get("google_ads_id") ?? "",
    };

    return NextResponse.json(body);
  } catch (error) {
    console.error("CONFIG API ERROR:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
