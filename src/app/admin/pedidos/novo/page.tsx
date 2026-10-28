import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { effectivePrice } from "@/lib/products";
import { getStoreScope, workingStore } from "@/lib/admin-store";
import { PageHeader, btn } from "@/components/admin/ui";
import { ManualOrderForm, type VariantOption } from "@/components/admin/manual-order-form";

export const metadata = { title: "Venda manual" };

type V = {
  id: string;
  name: string;
  price_cents: number;
  promo_price_cents: number | null;
  active: boolean | null;
  product: { name: string; active: boolean | null } | null;
};

export default async function NovaVendaPage() {
  const staff = await requirePermission("orders", "write");
  const supabase = await createClient();

  // multiloja: a venda sai do estoque da loja escolhida no seletor (em "Todas as lojas", da principal)
  const scope = await getStoreScope(staff.user_id);
  const store = workingStore(scope);

  const [{ data }, { data: stock }] = await Promise.all([
    supabase.from("product_variants").select("id, name, price_cents, promo_price_cents, active, product:products(name, active)"),
    supabase.from("store_stock").select("variant_id, stock, reserved").eq("store_id", store?.id ?? ""),
  ]);
  const availOf = new Map((stock ?? []).map((s) => [s.variant_id, Math.max(0, s.stock - s.reserved)]));

  const variants: VariantOption[] = ((data ?? []) as unknown as V[])
    .filter((v) => v.active !== false && v.product?.active !== false)
    .map((v) => ({
      id: v.id,
      label: `${v.product?.name ?? "?"}${v.name !== "Padrão" ? ` · ${v.name}` : ""}`,
      priceCents: effectivePrice(v),
      available: availOf.get(v.id) ?? 0,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

  return (
    <>
      <PageHeader
        title="Venda manual"
        desc={
          scope.multi ? (
            <>
              Venda fechada no WhatsApp ou no balcão. Fica registrada como paga e baixa o estoque de{" "}
              <b className="text-ink">🏬 {store?.name ?? "—"}</b>
              {!scope.current && <span className="mt-1 block text-xs">Para vender por outra loja, escolha a loja no seletor.</span>}
            </>
          ) : (
            "Venda fechada no WhatsApp ou no balcão. Fica registrada como paga e baixa o estoque."
          )
        }
        actions={<Link href="/admin/pedidos" className={btn("default", "sm")}>← Pedidos</Link>}
      />
      <ManualOrderForm variants={variants} />
    </>
  );
}
