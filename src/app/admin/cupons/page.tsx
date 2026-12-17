import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { brl, centsToInput } from "@/lib/format";
import { Card, Chip, Field, Flash, PageHeader, Section, Toggle, btn, inputCls, type Tone } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { CouponScopeFields, CouponValueFields } from "@/components/admin/coupon-scope";
import { MoneyInput } from "@/components/admin/money-input";
import { saveCoupon, toggleCoupon } from "./actions";
import { getOwner } from "@/lib/settings";
import { Authorship, ChangeHistory } from "@/components/admin/authorship";
import { StoreAccessPicker } from "@/components/admin/store-access-picker";
import { getStoreScope } from "@/lib/admin-store";

export const metadata = { title: "Cupons" };

type Coupon = {
  id: string;
  code: string;
  description: string | null;
  kind: "percent" | "fixed";
  value: number;
  scope: "all" | "category" | "product" | "binho";
  category_id: string | null;
  product_id: string | null;
  variant_id: string | null;
  min_subtotal_cents: number | null;
  max_uses: number | null;
  max_uses_per_user: number | null;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean | null;
  category: { name: string } | null;
  product: { name: string } | null;
  variant: { name: string } | null;
};

const PAID = ["paid", "preparing", "ready_for_pickup", "out_for_delivery", "delivered"];
const isoDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) : "");
const brDate = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const discountLabel = (c: Pick<Coupon, "kind" | "value">) => (c.kind === "percent" ? `${c.value}%` : brl(c.value));

export default async function CuponsPage({ searchParams }: { searchParams: Promise<{ editar?: string; ok?: string; erro?: string }> }) {
  const staff = await requirePermission("coupons", "read");
  const canWrite = can(staff, "coupons", "write");
  const { editar, ok, erro } = await searchParams;
  const supabase = await createClient();

  const [{ data }, { data: categories }, { data: products }, { data: redemptions }, { data: binhoRows }, owner, scope, { data: couponStoreRows }] = await Promise.all([
    supabase
      .from("coupons")
      .select("id, code, description, kind, value, scope, category_id, product_id, variant_id, min_subtotal_cents, max_uses, max_uses_per_user, starts_at, ends_at, active, category:categories(name), product:products(name), variant:product_variants(name)")
      .order("created_at", { ascending: false }),
    supabase.from("categories").select("id, name").order("sort_order"),
    supabase.from("products").select("id, name, variants:product_variants(id, name)").order("name"),
    createServiceClient().from("coupon_redemptions").select("coupon_id, order:orders(status)"),
    supabase.from("products").select("name").eq("binho_pick", true).eq("active", true).order("name"),
    getOwner(),
    // multiloja (4c): em que lojas cada cupom vale (sem linha = todas)
    getStoreScope(staff.user_id),
    createServiceClient().from("coupon_stores").select("coupon_id, store_id"),
  ]);
  const storesOf = new Map<string, string[]>();
  for (const r of couponStoreRows ?? []) storesOf.set(r.coupon_id, [...(storesOf.get(r.coupon_id) ?? []), r.store_id]);
  const storeName = new Map(scope.stores.map((s) => [s.id, s.name]));
  const whereLabel = (couponId: string) => {
    const ids = storesOf.get(couponId);
    return ids?.length ? ids.map((id) => storeName.get(id) ?? "outra loja").join(", ") : "todas as lojas";
  };
  const coupons = (data ?? []) as unknown as Coupon[];
  const editing = coupons.find((c) => c.id === editar) ?? null;

  const uses = new Map<string, { paid: number; pending: number }>();
  ((redemptions ?? []) as unknown as { coupon_id: string; order: { status: string } | null }[]).forEach((r) => {
    const u = uses.get(r.coupon_id) ?? { paid: 0, pending: 0 };
    if (r.order && PAID.includes(r.order.status)) u.paid++;
    else if (r.order?.status === "awaiting_payment") u.pending++;
    uses.set(r.coupon_id, u);
  });

  function status(c: Coupon): { label: string; tone: Tone } {
    const u = uses.get(c.id) ?? { paid: 0, pending: 0 };
    if (!c.active) return { label: "Inativo", tone: "neutral" };
    if (c.ends_at && new Date(c.ends_at) < new Date()) return { label: "Expirado", tone: "bad" };
    if (c.starts_at && new Date(c.starts_at) > new Date()) return { label: "Agendado", tone: "info" };
    if (c.max_uses && u.paid + u.pending >= c.max_uses) return { label: "Esgotado", tone: "bad" };
    return { label: "Ativo", tone: "ok" };
  }

  const scopeLabel = (c: Coupon) =>
    c.scope === "binho"
      ? `★ Escolha do ${owner.name} (${binhoRows?.length ?? 0} produto${binhoRows?.length === 1 ? "" : "s"})`
      : c.scope === "category"
      ? `Categoria: ${c.category?.name ?? "?"}`
      : c.scope === "product"
        ? `Produto: ${c.product?.name ?? "?"}${c.variant ? ` (só ${c.variant.name})` : ""}`
        : "Todos os produtos";

  return (
    <>
      <PageHeader
        title="Cupons"
        desc="Usos contados em pedidos pagos. Pedido expirado ou cancelado devolve o uso."
        actions={
          canWrite && (
            <Link href="/admin/cupons#formulario" className={btn(editing ? "primary" : "default", "sm")}>
              + Novo cupom
            </Link>
          )
        }
      />
      <Flash ok={ok} erro={erro} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_440px]">
        <Card>
          {coupons.length === 0 ? (
            <div className="px-6 py-14 text-center text-muted">
              <div className="text-4xl">🏷️</div>
              <p className="mt-3 font-semibold text-ink">Nenhum cupom ainda. Crie o primeiro em “Novo cupom”.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="rtable w-full text-sm">
                <thead>
                  <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 font-semibold">Código</th>
                    <th className="px-4 py-3 font-semibold">Desconto</th>
                    <th className="px-4 py-3 font-semibold">Usos</th>
                    <th className="px-4 py-3 font-semibold">Validade</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {coupons.map((c) => {
                    const u = uses.get(c.id) ?? { paid: 0, pending: 0 };
                    const st = status(c);
                    const pct = c.max_uses ? Math.min(100, ((u.paid + u.pending) / c.max_uses) * 100) : 0;
                    return (
                      <tr key={c.id} className={`border-t border-line-2 align-middle ${c.id === editar ? "bg-brand-50" : ""}`}>
                        <td data-main className="px-4 py-3">
                          <b className="font-mono">{c.code}</b>
                          {c.description && <span className="block text-xs text-muted">{c.description}</span>}
                        </td>
                        <td data-label="Desconto" className="px-4 py-3">
                          <b>{discountLabel(c)}</b>
                          <span className="block text-xs text-muted">{scopeLabel(c)}</span>
                          {!!c.min_subtotal_cents && <span className="block text-xs text-muted">mín. {brl(c.min_subtotal_cents)}</span>}
                          {scope.multi && <span className="block text-xs text-muted">🏬 vale em {whereLabel(c.id)}</span>}
                        </td>
                        <td data-label="Usos" className="px-4 py-3 whitespace-nowrap">
                          {u.paid}
                          {c.max_uses ? ` / ${c.max_uses}` : " / ∞"}
                          {u.pending > 0 && <span className="block text-xs text-amber">+{u.pending} aguardando</span>}
                          {c.max_uses && (
                            <span className="mt-1 block h-1.5 w-20 overflow-hidden rounded-full bg-line-2 max-md:ml-auto">
                              <i className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                            </span>
                          )}
                        </td>
                        <td data-label="Validade" className="px-4 py-3 text-xs text-muted">
                          {c.ends_at ? `até ${brDate(c.ends_at)}` : "sem fim"}
                          {c.max_uses_per_user && <span className="block">{c.max_uses_per_user}x por cliente</span>}
                        </td>
                        <td data-label="Status" className="px-4 py-3"><Chip tone={st.tone}>{st.label}</Chip></td>
                        <td data-actions className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {canWrite && (
                              <form action={toggleCoupon.bind(null, c.id, !c.active)}>
                                <SubmitButton pendingText="…" className={btn("ghost", "sm")}>{c.active ? "Desativar" : "Ativar"}</SubmitButton>
                              </form>
                            )}
                            <Link href={`/admin/cupons?editar=${c.id}#formulario`} className={btn("default", "sm")}>{canWrite ? "Editar" : "Ver"}</Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="scroll-mt-24 p-5 sm:p-6 xl:sticky xl:top-6">
          <span id="formulario" className="block scroll-mt-24" />
          <form action={saveCoupon.bind(null, editing?.id ?? null)} key={editing?.id ?? "novo"}>
            <fieldset disabled={!canWrite}>
              <Section first title={editing ? `Editar ${editing.code}` : "Novo cupom"}>
                <Field label="Código" required hint="Só letras e números. O cliente digita exatamente isso.">
                  <input name="code" required defaultValue={editing?.code} placeholder="NATAL15" className={`${inputCls} font-mono uppercase`} />
                </Field>
                <Field label="Descrição interna" hint="Só a equipe vê. Ex.: campanha Dia das Crianças.">
                  <input name="description" defaultValue={editing?.description ?? ""} className={inputCls} />
                </Field>
                <CouponValueFields defaultKind={editing?.kind ?? "percent"} defaultValue={editing?.value} />

                <CouponScopeFields
                  defaultScope={editing?.scope ?? "all"}
                  defaultCategory={editing?.category_id ?? ""}
                  defaultProduct={editing?.product_id ?? ""}
                  defaultVariant={editing?.variant_id ?? ""}
                  categories={categories ?? []}
                  binhoProducts={(binhoRows ?? []).map((p) => p.name)}
                  ownerName={owner.name}
                  products={((products ?? []) as unknown as { id: string; name: string; variants: { id: string; name: string }[] }[]).map((p) => ({
                    ...p,
                    variants: [...p.variants].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
                  }))}
                />

                <div className="grid gap-x-4 sm:grid-cols-2">
                  <Field label="Pedido mínimo (R$)">
                    <MoneyInput name="min_subtotal" defaultCents={editing?.min_subtotal_cents || null} placeholder="0,00" />
                  </Field>
                  <Field label="Limite total de usos" hint="Vazio = ilimitado.">
                    <input name="max_uses" inputMode="numeric" defaultValue={editing?.max_uses ?? ""} placeholder="ilimitado" className={inputCls} />
                  </Field>
                  <Field label="Usos por cliente" hint="Vazio = ilimitado.">
                    <input name="max_uses_per_user" inputMode="numeric" defaultValue={editing ? editing.max_uses_per_user ?? "" : "1"} className={inputCls} />
                  </Field>
                  <div />
                  <Field label="Válido a partir de">
                    <input type="date" name="starts_at" defaultValue={isoDate(editing?.starts_at ?? null)} className={inputCls} />
                  </Field>
                  <Field label="Válido até" hint="Inclui o dia todo. Vazio = sem fim.">
                    <input type="date" name="ends_at" defaultValue={isoDate(editing?.ends_at ?? null)} className={inputCls} />
                  </Field>
                </div>
                <div className="mt-5">
                  <Toggle name="active" defaultChecked={editing ? editing.active !== false : true} label="Ativo" />
                </div>
              </Section>
              {scope.multi && (
                <Section title="Vale em" desc="Cupom de uma loja só é recusado no site quando o cliente compra em outra loja.">
                  <div className="mt-3">
                    <StoreAccessPicker
                      stores={scope.stores}
                      defaultAll={editing ? !storesOf.get(editing.id)?.length : scope.canAll}
                      defaultIds={editing ? storesOf.get(editing.id) ?? [] : scope.current ? [scope.current.id] : []}
                      canAll={scope.canAll}
                      disabled={!canWrite}
                    />
                  </div>
                </Section>
              )}
              {canWrite && (
                <div className="mt-6 flex gap-2">
                  <SubmitButton className={btn("primary")}>{editing ? "Salvar cupom" : "Criar cupom"}</SubmitButton>
                  {editing && <Link href="/admin/cupons" className={btn("ghost")}>Cancelar</Link>}
                </div>
              )}
            </fieldset>
          </form>
          {editing && (
            <div className="mt-6 space-y-3 border-t border-line-2 pt-4">
              <Authorship table="coupons" id={editing.id} />
              <ChangeHistory
                sources={[
                  { table: "coupons", keys: [editing.id] },
                  // lojas em que o cupom vale (multiloja): "Adicionou/Removeu · Vale em Intell …"
                  { table: "coupon_stores", keys: scope.stores.map((s) => `${editing.id}:${s.id}`) },
                ]}
                labels={Object.fromEntries(scope.stores.map((s) => [`${editing.id}:${s.id}`, `Vale em ${s.name}`]))}
              />
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
