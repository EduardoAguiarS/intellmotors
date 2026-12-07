import { notFound, redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { loadOrderReceipt } from "@/lib/receipt-data";
import { ReceiptScreen } from "../../receipt-screen";

export const metadata = { title: "Recibo" };

/** Recibo da venda para a equipe (modelo da loja, 07/12/2026). */
export default async function ReciboPedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");
  if (!can(staff, "orders", "read")) redirect("/admin");
  const { id } = await params;
  // a pessoa precisa enxergar a venda (loja e sigilo entre vendedores, pelas regras do banco)
  const supabase = await createClient();
  const { data: seen } = await supabase.from("orders").select("id, store_id").eq("id", id).maybeSingle();
  if (!seen) notFound();
  const scope = await getStoreScope(staff.user_id);
  if (!canSeeStore(scope, seen.store_id)) notFound();
  const r = await loadOrderReceipt({ id });
  if (!r) notFound();
  return <ReceiptScreen r={r} back={`/admin/pedidos/${id}`} />;
}
