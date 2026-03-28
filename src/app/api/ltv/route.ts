import { NextResponse } from "next/server";

import { getUserLTV } from "@/lib/ltv";

export async function GET(request: Request) {
  const userId = new URL(request.url).searchParams.get("userId");
  if (!userId?.trim()) {
    return NextResponse.json({ error: "Missing userId" }, { status: 400 });
  }

  try {
    console.log("[ltv] userId", userId);
    const ltv = await getUserLTV(userId);
    return NextResponse.json({ ltv });
  } catch (error) {
    console.error("[ltv]", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
