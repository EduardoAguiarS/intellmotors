import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { effectivePrice } from "@/lib/products";
import { PageHeader, btn } from "@/components/admin/ui";
import { ManualOrderForm, type VariantOption } from "@/components/admin/manual-order-form";

export const metadata = { title: "Venda manual" };

type V = {
  id: string;
  name: string;
  price_cents: number;
  promo_price_cents: number | null;
  stock: number;
  reserved: number;
  active: boolean | null;
  product: { name: string; active: boolean | null } | null;
};

export default async function NovaVendaPage() {
  await requirePermission("orders", "write");
  const supabase = await createClient();
  const { data } = await supabase
    .from("product_variants")
    .select("id, name, price_cents, promo_price_cents, stock, reserved, active, product:products(name, active)");

  const variants: VariantOption[] = ((data ?? []) as unknown as V[])
    .filter((v) => v.active !== false && v.product?.active !== false)
    .map((v) => ({
      id: v.id,
      label: `${v.product?.name ?? "?"}${v.name !== "Padrão" ? ` · ${v.name}` : ""}`,
      priceCents: effectivePrice(v),
      available: Math.max(0, v.stock - v.reserved),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

  return (
    <>
      <PageHeader
        title="Venda manual"
        desc="Venda fechada no WhatsApp ou no balcão. Fica registrada como paga e baixa o estoque."
        actions={<Link href="/admin/pedidos" className={btn("default", "sm")}>← Pedidos</Link>}
      />
      <ManualOrderForm variants={variants} />
    </>
  );
}
