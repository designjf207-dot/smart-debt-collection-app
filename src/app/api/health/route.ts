import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const workspace = await getWorkspace();
    return Response.json({
      ok: true,
      customers: workspace.customers.length,
      invoices: workspace.invoices.length,
      payments: workspace.payments.length,
    });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
