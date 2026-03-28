import { NextResponse } from "next/server";

import { getTopLTVUsers } from "@/lib/ltv";

export async function GET() {
  try {
    const users = await getTopLTVUsers();
    return NextResponse.json({ users });
  } catch {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
