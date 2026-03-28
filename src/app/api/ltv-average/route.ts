import { NextResponse } from "next/server";

import { getAverageLTV } from "@/lib/ltv";

export async function GET() {
  try {
    const raw = await getAverageLTV();
    const averageLtv =
      typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
    return NextResponse.json({ averageLtv });
  } catch {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
