import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { effectivePrice } from "@/lib/products";
import { getStoreScope, shortStoreName } from "@/lib/admin-store";
import { Card, PageHeader, btn } from "@/components/admin/ui";
import { ManualOrderForm, type VariantOption } from "@/components/admin/manual-order-form";
import { sellersOf } from "@/lib/sellers";

export const metadata = { title: "Venda manual" };

type V = {
  id: string;
  name: string;
  price_cents: number;
  promo_price_cents: number | null;
  active: boolean | null;
  product: { name: string; active: boolean | null } | null;
};

export default async function NovaVendaPage({ searchParams }: { searchParams: Promise<{ loja?: string }> }) {
  const staff = await requirePermission("orders", "write");
  const { loja } = await searchParams;
  const supabase = await createClient();

  // multiloja: a venda sai do estoque da loja escolhida no seletor. Em "Todas as lojas", pergunta antes (07/12/2026).
  const scope = await getStoreScope(staff.user_id);
  const store = scope.current ?? scope.stores.find((s) => s.id === loja) ?? (scope.stores.length === 1 ? scope.stores[0] : null);
  const back = <Link href="/admin/pedidos" className={btn("default", "sm")}>← Pedidos</Link>;

  if (!store) {
    return (
      <>
        <PageHeader title="Venda manual" desc="Em qual loja foi a venda? O estoque sai dessa loja." actions={back} />
        <Card className="max-w-[560px] p-5 sm:p-6">
          {scope.stores.length === 0 ? (
            <p className="text-sm text-muted">Seu acesso não inclui nenhuma loja.</p>
          ) : (
            <ul className="grid gap-2">
              {scope.stores.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/pedidos/novo?loja=${s.id}`} className={`${btn("default")} w-full justify-start`}>
                    🏬 {s.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </>
    );
  }

  const [{ data }, { data: stock }] = await Promise.all([
    supabase.from("product_variants").select("id, name, price_cents, promo_price_cents, active, product:products(name, active)"),
    supabase.from("store_stock").select("variant_id, stock, reserved").eq("store_id", store.id),
  ]);
  const availOf = new Map((stock ?? []).map((s) => [s.variant_id, Math.max(0, s.stock - s.reserved)]));
  // produto em outra loja (09/12/2026): quanto tem nas outras lojas, para o vendedor saber onde buscar
  const db = createServiceClient();
  const [{ data: others }, { data: otherStock }] = await Promise.all([
    db.from("stores").select("id, name").eq("active", true).neq("id", store.id),
    db.from("store_stock").select("store_id, variant_id, stock, reserved").neq("store_id", store.id),
  ]);
  const otherName = new Map((others ?? []).map((s) => [s.id, shortStoreName(s.name)]));
  const elsewhereOf = new Map<string, string[]>();
  for (const r of otherStock ?? []) {
    const name = otherName.get(r.store_id);
    const avail = r.stock - r.reserved;
    if (!name || avail <= 0) continue;
    elsewhereOf.set(r.variant_id, [...(elsewhereOf.get(r.variant_id) ?? []), `${name}: ${avail}`]);
  }

  const variants: VariantOption[] = ((data ?? []) as unknown as V[])
    .filter((v) => v.active !== false && v.product?.active !== false)
    .map((v) => ({
      id: v.id,
      label: `${v.product?.name ?? "?"}${v.name !== "Padrão" ? ` · ${v.name}` : ""}`,
      priceCents: effectivePrice(v),
      available: availOf.get(v.id) ?? 0,
      elsewhere: elsewhereOf.get(v.id)?.join(" · "),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

  // vendedor da venda (0066): já vem quem está lançando
  const sellers = await sellersOf(store.id);

  return (
    <>
      <PageHeader
        title="Venda manual"
        desc={
          scope.multi ? (
            <>
              Venda fechada no WhatsApp ou no balcão. Fica registrada como paga e baixa o estoque de{" "}
              <b className="text-ink">🏬 {store.name}</b>
              {!scope.current && (
                <Link href="/admin/pedidos/novo" className="ml-2 text-xs font-medium text-brand-700 hover:underline">
                  Trocar loja
                </Link>
              )}
            </>
          ) : (
            "Venda fechada no WhatsApp ou no balcão. Fica registrada como paga e baixa o estoque."
          )
        }
        actions={back}
      />
      <ManualOrderForm key={store.id} variants={variants} sellers={sellers} me={staff.user_id} storeId={store.id} />
    </>
  );
}
