import { NextResponse } from "next/server";

import { getRevenueTimeseries } from "@/lib/ltv";

export async function GET() {
  try {
    const raw = await getRevenueTimeseries();
    const data = Array.isArray(raw) ? raw : [];
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
