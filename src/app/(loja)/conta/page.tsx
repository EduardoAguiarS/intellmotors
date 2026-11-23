import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { brl, fmtWith } from "@/lib/format";
import { formatCep } from "@/lib/cep";
import { ORDER_STATUS, PAYMENT_LABEL, type PaymentMethod } from "@/lib/orders";
import { isoToBr, maskCpf, maskPhone } from "@/lib/validators";
import { waLink } from "@/lib/store";
import { getSiteContact } from "@/lib/site-store";
import { SubmitButton } from "@/components/admin/submit-button";
import { AddressFields } from "@/components/store/address-fields";
import { saveProfile } from "./actions";
import { PrivacySection } from "@/components/store/privacy-section";

export const metadata = { title: "Minha conta" };

type Order = {
  id: string;
  number: number;
  status: string;
  payment_method: PaymentMethod | null;
  total_cents: number;
  created_at: string;
  items: { product_name: string; variant_name: string; quantity: number }[];
};

const tone: Record<string, string> = {
  ok: "bg-green/10 text-green", warn: "bg-amber/10 text-amber", bad: "bg-red/10 text-red", info: "bg-blue/10 text-blue", neutral: "bg-line-2 text-ink-2",
};
const input =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15";
const lbl = "mb-1.5 mt-3.5 block text-[13px] font-semibold text-ink-2";

export default async function ContaPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/entrar?next=/conta");
  const { ok, erro } = await searchParams;
  const supabase = await createClient();

  const [{ data: p }, { data }, { count: openTickets }] = await Promise.all([
    supabase.from("profiles").select("full_name, whatsapp, phone_is_whatsapp, cpf, birth_date, cep, street, number, complement, district, city, state, created_at, marketing_opt_in").eq("id", user.id).maybeSingle(),
    supabase
      .from("orders")
      .select("id, number, status, payment_method, total_cents, created_at, items:order_items(product_name, variant_name, quantity)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("support_tickets")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .neq("status", "resolved"),
  ]);
  const orders = (data ?? []) as unknown as Order[];
  const contact = await getSiteContact(); // loja que o site está mostrando (multiloja)
  const missing = [!p?.cpf && "CPF", !p?.birth_date && "data de nascimento", !p?.whatsapp && "telefone"].filter(Boolean);

  return (
    <div className="mx-auto max-w-[1240px] px-6 pt-6">
      <div className="grid items-start gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-[140px]">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-brand to-[#ffb45c] text-sm font-bold uppercase text-white">
              {(p?.full_name ?? user.email ?? "?").slice(0, 2)}
            </span>
            <div className="min-w-0">
              <b className="block truncate">{p?.full_name ?? "Cliente"}</b>
              {p?.created_at && (
                <span className="text-xs text-muted">cliente desde {fmtWith(p.created_at, { month: "short", year: "numeric" })}</span>
              )}
            </div>
          </div>
          <nav className="mt-4 space-y-1 text-sm">
            <a href="#pedidos" className="block rounded-xl bg-brand-50 px-3 py-2.5 font-semibold text-brand-700">📦 Meus pedidos</a>
            <a href="#dados" className="block rounded-xl px-3 py-2.5 hover:bg-line-2">👤 Meus dados</a>
            <a href="#privacidade" className="block rounded-xl px-3 py-2.5 hover:bg-line-2">🔒 Privacidade</a>
            <Link href="/suporte" className="flex items-center justify-between rounded-xl px-3 py-2.5 hover:bg-line-2">
              <span>🛠️ Suporte e garantia</span>
              {!!openTickets && (
                <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-[#14161A]" title="Chamados em andamento">
                  {openTickets}
                </span>
              )}
            </Link>
            <a href={waLink("Olá! Preciso de ajuda com minha conta/pedido.", contact.whatsapp)} target="_blank" rel="noopener" className="block rounded-xl px-3 py-2.5 hover:bg-line-2">
              💬 Falar com a loja
            </a>
            <form action="/auth/sair" method="post">
              <button className="w-full rounded-xl px-3 py-2.5 text-left text-muted hover:bg-line-2">↩ Sair</button>
            </form>
          </nav>
        </aside>

        <div className="space-y-5">
          {(ok || erro) && (
            <p className={`rounded-2xl px-4 py-3 text-sm ${erro ? "bg-red/10 text-[#7a1f23]" : "bg-green/10 text-[#0f5132]"}`}>{erro ?? `✔ ${ok}`}</p>
          )}

          <section id="pedidos" className="scroll-mt-40 rounded-2xl border border-line bg-white p-6">
            <h1 className="font-display text-xl font-bold">Meus pedidos</h1>
            {orders.length === 0 ? (
              <div className="py-10 text-center text-muted">
                <div className="text-4xl">📦</div>
                <p className="mt-2">Você ainda não fez pedidos.</p>
                <Link href="/catalogo" className="mt-4 inline-flex rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white">Ver produtos</Link>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-line-2">
                {orders.map((o) => {
                  const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: "neutral" as const };
                  return (
                    <Link key={o.id} href={`/pedido/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3.5 hover:bg-bg/60 sm:flex-nowrap">
                      <div className="w-16 shrink-0">
                        <b>#{o.number}</b>
                        <span className="block text-xs text-muted">{fmtWith(o.created_at, { day: "2-digit", month: "2-digit" })}</span>
                      </div>
                      <div className="min-w-0 flex-1 text-sm">
                        <span className="line-clamp-1">{o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}x ` : ""}${i.product_name}`).join(", ")}</span>
                        <span className="text-xs text-muted">{o.payment_method ? PAYMENT_LABEL[o.payment_method] : ""}</span>
                      </div>
                      <b className="text-sm">{brl(o.total_cents)}</b>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone[st.tone]}`}>{st.label}</span>
                      {o.status === "awaiting_payment" && <span className="text-xs font-semibold text-brand-700">Pagar →</span>}
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <section id="dados" className="scroll-mt-40 rounded-2xl border border-line bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold">Meus dados</h2>
              {missing.length > 0 && (
                <span className="rounded-full bg-amber/10 px-3 py-1 text-xs font-semibold text-amber">falta: {missing.join(", ")}</span>
              )}
            </div>
            <p className="mt-1 text-[13px] text-muted">CPF e nascimento são exigidos para pagar e para emitir a garantia. E-mail: {user.email}</p>
            <form action={saveProfile}>
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className="block sm:col-span-2"><span className={lbl}>Nome completo</span><input name="full_name" defaultValue={p?.full_name ?? ""} className={input} /></label>
                <label className="block"><span className={lbl}>CPF</span><input name="cpf" defaultValue={maskCpf(p?.cpf ?? "")} inputMode="numeric" placeholder="000.000.000-00" className={input} /></label>
                <label className="block"><span className={lbl}>Data de nascimento</span><input name="birth" defaultValue={isoToBr(p?.birth_date)} placeholder="dd/mm/aaaa" className={input} /></label>
                <div>
                  <label className="block"><span className={lbl}>Telefone</span><input name="whatsapp" defaultValue={maskPhone(p?.whatsapp ?? "")} inputMode="tel" placeholder="(18) 99999-0000" className={input} /></label>
                  <label className="mt-2 flex items-center gap-2 text-sm text-ink-2">
                    <input type="checkbox" name="phone_is_whatsapp" defaultChecked={p?.phone_is_whatsapp !== false} className="h-4 w-4 accent-brand" />
                    Este número é WhatsApp
                  </label>
                </div>
              </div>
              <h3 className="mt-6 text-sm font-semibold">Endereço de entrega</h3>
              <AddressFields
                initial={{
                  cep: p?.cep ?? "",
                  street: p?.street ?? "",
                  number: p?.number ?? "",
                  complement: p?.complement ?? "",
                  district: p?.district ?? "",
                  city: p?.city ?? "",
                  state: p?.state ?? "",
                }}
              />
              <SubmitButton className="mt-5 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">Salvar</SubmitButton>
            </form>
          </section>

          <PrivacySection marketing={!!p?.marketing_opt_in} />

          <p className="text-center text-xs text-muted">Dúvidas? {contact.whatsappDisplay} · {contact.hours}</p>
        </div>
      </div>
    </div>
  );
}
