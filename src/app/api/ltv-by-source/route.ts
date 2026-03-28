import { NextResponse } from "next/server";

import { getLTVBySource } from "@/lib/ltv";

export async function GET() {
  try {
    const raw = await getLTVBySource();
    const ltvBySource =
      raw !== null && typeof raw === "object" && !Array.isArray(raw)
        ? raw
        : {};
    return NextResponse.json({ ltvBySource });
  } catch {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
