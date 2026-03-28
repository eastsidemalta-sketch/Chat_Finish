import { NextResponse } from "next/server";

import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import Stripe from "stripe";

type CountryRow = {
  country: string;
  revenue: number;
  orders: number;
};

type DetailedRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  country: string;
  email: string;
};

type CreatedFilterResult =
  | { ok: true; created?: { gte: number; lte: number } }
  | { ok: false; error: string };

const ROME = "Europe/Rome";

function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? "eastside.malta@gmail.com";
  return new Set(
    raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

async function requireAdmin(request: Request): Promise<NextResponse | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return NextResponse.json(
      { error: "Server misconfiguration" },
      { status: 500 },
    );
  }
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createClient(url, anonKey);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!getAdminEmails().has(user.email.toLowerCase())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}

/**
 * No month/year → no `created` filter (backward compatible: all charges).
 * year only → Jan 1 00:00 – Dec 31 23:59:59.999 Europe/Rome.
 * month + year → first–last instant of that month in Europe/Rome.
 */
function parseCreatedFilter(searchParams: URLSearchParams): CreatedFilterResult {
  const monthStr = searchParams.get("month");
  const yearStr = searchParams.get("year");

  if (!monthStr && !yearStr) {
    return { ok: true };
  }

  if (monthStr && !yearStr) {
    return { ok: false, error: "year is required when month is set" };
  }

  const year = yearStr ? Number.parseInt(yearStr, 10) : NaN;
  if (Number.isNaN(year) || year < 2000 || year > 2100) {
    return { ok: false, error: "Invalid year (use YYYY, 2000–2100)" };
  }

  if (monthStr) {
    const month = Number.parseInt(monthStr, 10);
    if (Number.isNaN(month) || month < 1 || month > 12) {
      return { ok: false, error: "Invalid month (use 1–12)" };
    }
    const start = DateTime.fromObject(
      { year, month, day: 1 },
      { zone: ROME },
    ).startOf("day");
    const end = start.endOf("month");
    return {
      ok: true,
      created: {
        gte: Math.floor(start.toSeconds()),
        lte: Math.floor(end.toSeconds()),
      },
    };
  }

  const start = DateTime.fromObject(
    { year, month: 1, day: 1 },
    { zone: ROME },
  ).startOf("day");
  const end = DateTime.fromObject(
    { year, month: 12, day: 31 },
    { zone: ROME },
  ).endOf("day");
  return {
    ok: true,
    created: {
      gte: Math.floor(start.toSeconds()),
      lte: Math.floor(end.toSeconds()),
    },
  };
}

function chargeCountry(charge: Stripe.Charge): string {
  return charge.billing_details?.address?.country?.trim() || "Unknown";
}

function chargeEmail(charge: Stripe.Charge): string {
  return (
    charge.billing_details?.email?.trim() ||
    charge.receipt_email?.trim() ||
    ""
  );
}

export async function GET(request: Request) {
  const forbidden = await requireAdmin(request);
  if (forbidden) return forbidden;

  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    return NextResponse.json(
      { error: "Missing STRIPE_SECRET_KEY" },
      { status: 500 },
    );
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format");
  const countryParam = url.searchParams.get("country");
  const countryFilter = countryParam?.trim().toUpperCase() || null;

  if (
    format &&
    format !== "csv" &&
    format !== "detailed" &&
    format !== "detailed-csv"
  ) {
    return NextResponse.json({ error: "Invalid format" }, { status: 400 });
  }

  const parsed = parseCreatedFilter(url.searchParams);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const stripe = new Stripe(secret);
  const byCountry = new Map<string, { revenue: number; orders: number }>();
  const detailedRows: DetailedRow[] = [];

  const listParams: Stripe.ChargeListParams = { limit: 100 };
  if (parsed.created) {
    listParams.created = {
      gte: parsed.created.gte,
      lte: parsed.created.lte,
    };
  }

  const isDetailed = format === "detailed" || format === "detailed-csv";

  try {
    for await (const charge of stripe.charges.list(listParams)) {
      if (charge.status !== "succeeded") continue;
      if (charge.currency !== "eur") continue;
      const country = chargeCountry(charge);
      if (
        countryFilter &&
        country.toUpperCase() !== countryFilter
      ) {
        continue;
      }

      if (isDetailed) {
        detailedRows.push({
          id: charge.id,
          date: new Date(charge.created * 1000).toISOString(),
          amount: Math.round((charge.amount / 100) * 100) / 100,
          currency: charge.currency,
          country,
          email: chargeEmail(charge),
        });
        continue;
      }

      const cur = byCountry.get(country) ?? { revenue: 0, orders: 0 };
      const amountMainUnit = charge.amount / 100;
      cur.revenue += amountMainUnit;
      cur.orders += 1;
      byCountry.set(country, cur);
    }
  } catch (e) {
    console.error("stripe-report:", e);
    return NextResponse.json(
      { error: "Stripe report failed" },
      { status: 500 },
    );
  }

  if (format === "detailed") {
    return NextResponse.json({ data: detailedRows });
  }

  if (format === "detailed-csv") {
    const header = "id,date,amount,currency,country,email\n";
    const lines = detailedRows
      .map(
        (r) =>
          `${escapeCsv(r.id)},${escapeCsv(r.date)},${r.amount.toFixed(2)},${escapeCsv(r.currency)},${escapeCsv(r.country)},${escapeCsv(r.email)}`,
      )
      .join("\n");
    return new NextResponse(header + lines, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="stripe-fiscal-report-detailed.csv"',
      },
    });
  }

  const rows: CountryRow[] = Array.from(byCountry.entries())
    .map(([country, v]) => ({
      country,
      revenue: Math.round(v.revenue * 100) / 100,
      orders: v.orders,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  if (format === "csv") {
    const header = "country,revenue,orders\n";
    const lines = rows
      .map((r) => `${escapeCsv(r.country)},${r.revenue.toFixed(2)},${r.orders}`)
      .join("\n");
    return new NextResponse(header + lines, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="stripe-fiscal-report.csv"',
      },
    });
  }

  return NextResponse.json({ data: rows });
}

function escapeCsv(s: string): string {
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
