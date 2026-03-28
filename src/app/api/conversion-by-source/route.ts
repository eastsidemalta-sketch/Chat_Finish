import { NextResponse } from "next/server";

import { getConversionBySource } from "@/lib/ltv";

export async function GET() {
  try {
    const raw = await getConversionBySource();
    const data =
      raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
