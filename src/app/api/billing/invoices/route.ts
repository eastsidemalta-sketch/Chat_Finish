import { NextResponse } from "next/server";

import { getUserFromBearer } from "@/lib/client-area/auth-session";
import { getCustomerInvoices } from "@/lib/client-area/stripe-billing";
import { getClientAreaSupabaseAdmin } from "@/lib/client-area/supabase-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await getUserFromBearer(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const supabase = getClientAreaSupabaseAdmin();
    const { data: row, error } = await supabase
      .from("client_area_billing_sync")
      .select("stripe_customer_id")
      .eq("user_id", auth.user.id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: 500 },
      );
    }

    const customerId =
      row && typeof row.stripe_customer_id === "string"
        ? row.stripe_customer_id
        : null;
    if (!customerId) {
      return NextResponse.json({ invoices: [] });
    }

    const invoices = await getCustomerInvoices(customerId);
    return NextResponse.json({
      invoices: invoices.map((inv) => ({
        id: inv.id,
        number: inv.number,
        status: inv.status,
        amount_paid: inv.amount_paid,
        currency: inv.currency,
        hosted_invoice_url: inv.hosted_invoice_url,
        invoice_pdf: inv.invoice_pdf,
        created: inv.created,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
