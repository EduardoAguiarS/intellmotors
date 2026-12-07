import { notFound, redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { STORE_COLUMNS, formatWhatsapp } from "@/lib/stores";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { payLabel } from "@/lib/sale-payment";
import { ReceiptPaper } from "@/components/receipt-paper";
import { PrintBar } from "../../print-bar";
import { PRINT_CSS, storeHeader, type ReceiptStore } from "../../receipt-utils";

export const metadata = { title: "Recibo" };

/** Recibo do orçamento solar Fechado (07/12/2026, modelo da loja). Só para a equipe que vê o pedido. */
export default async function ReciboSolarPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");
  if (!can(staff, "solar", "read")) redirect("/admin");
  const { id } = await params;
  const supabase = await createClient();
  const { data: q } = await supabase
    .from("solar_quotes")
    .select("id, code, store_id, status, name, whatsapp, address, city, state, closed_cents, closed_at, system_kwp, product_id, paid_with, paid_installments, handled_by")
    .eq("id", id)
    .maybeSingle();
  if (!q || q.status !== "won" || q.closed_cents == null) notFound();
  const scope = await getStoreScope(staff.user_id);
  if (!canSeeStore(scope, q.store_id)) notFound();
  const db = createServiceClient();
  const [{ data: store }, { data: seller }, { data: kit }] = await Promise.all([
    db.from("stores").select(`${STORE_COLUMNS}, legal_name, state_reg`).eq("id", q.store_id).maybeSingle(),
    q.handled_by ? db.from("staff_users").select("display_name").eq("user_id", q.handled_by).maybeSingle() : Promise.resolve({ data: null }),
    q.product_id ? db.from("products").select("name").eq("id", q.product_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const kwp = q.system_kwp != null ? `${String(q.system_kwp).replace(".", ",")} kWp` : null;
  const kitName = (kit as { name: string } | null)?.name ?? null;
  const desc = ["Sistema de energia solar", kwp, kitName].filter(Boolean).join(" · ");

  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <style>{PRINT_CSS}</style>
      <PrintBar back={`/admin/solar/${q.id}`} />
      <ReceiptPaper
        d={{
          store: storeHeader(store as unknown as ReceiptStore | null),
          items: [{ code: "1", desc, qty: 1, unitCents: q.closed_cents, totalCents: q.closed_cents }],
          feeCents: 0,
          grossCents: q.closed_cents,
          discountCents: 0,
          totalCents: q.closed_cents,
          payment: payLabel(q.paid_with, q.paid_installments),
          ref: `Orçamento: ${q.code ?? ""}${q.closed_at ? ` · fechado em ${fmtDate(q.closed_at, "")}` : ""}`,
          seller: (seller as { display_name: string | null } | null)?.display_name ?? null,
          customer: {
            name: q.name,
            address: [q.address, [q.city, q.state].filter(Boolean).join("/")].filter(Boolean).join(", ") || null,
            doc: null,
            phone: q.whatsapp ? formatWhatsapp(q.whatsapp) : null,
          },
          issuedAt: fmtDateTime(new Date().toISOString()),
        }}
      />
    </main>
  );
}
