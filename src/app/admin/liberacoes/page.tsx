import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { formatCep } from "@/lib/cep";
import { maskPhone } from "@/lib/validators";
import { STORE, waTo } from "@/lib/store";
import { currentOrigin } from "@/lib/origin";
import { Card, Chip, Field, Flash, Hint, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { CopyButton } from "@/components/admin/copy-button";
import { MoneyInput } from "@/components/admin/money-input";
import { refuseSale, releaseSale } from "./actions";
import { getStoreScope, shortStoreName, storeFilterIds } from "@/lib/admin-store";

export const metadata = { title: "Liberação de vendas" };

const TABS = [
  { id: "pendentes", label: "Pendentes", statuses: ["pending"] },
  { id: "liberadas", label: "Liberadas", statuses: ["released"] },
  { id: "usadas", label: "Viraram pedido", statuses: ["used"] },
  { id: "recusadas", label: "Recusadas", statuses: ["refused"] },
  { id: "expiradas", label: "Expiradas", statuses: ["expired"] },
] as const;

type Req = {
  id: string;
  store_id: string;
  user_id: string;
  cep: string;
  city: string | null;
  state: string | null;
  status: string;
  admin_note: string | null;
  created_at: string;
  decided_at: string | null;
  items: { name: string; quantity: number; unit_price_cents: number }[];
  token: { token: string; delivery_fee_cents: number; expires_at: string; used_at: string | null } | null;
};

const ago = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return `há ${min} min`;
  if (min < 60 * 24) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} dia(s)`;
};
const fmt = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default async function LiberacoesPage({ searchParams }: { searchParams: Promise<{ aba?: string; ok?: string; erro?: string }> }) {
  const staff = await requirePermission("releases", "read");
  const canWrite = can(staff, "releases", "write");
  const { aba = "pendentes", ok, erro } = await searchParams;
  const tab = TABS.find((t) => t.id === aba) ?? TABS[0];
  const db = createServiceClient(); // precisa ler nome/WhatsApp do cliente e o token, que o cliente não enxerga
  const origin = await currentOrigin();

  // multiloja (3d-3): a chave de serviço passa por cima do RLS, então a loja é filtrada aqui (seletor + lojas da pessoa)
  const scope = await getStoreScope(staff.user_id);
  const ids = storeFilterIds(scope);
  const storeName = new Map(scope.stores.map((s) => [s.id, shortStoreName(s.name)]));
  const showStore = scope.multi && !scope.current;

  let qList = db
    .from("sale_release_requests")
    .select("id, store_id, user_id, cep, city, state, status, admin_note, created_at, decided_at, items, token:sale_release_tokens(token, delivery_fee_cents, expires_at, used_at)")
    .in("status", [...tab.statuses])
    .order("created_at", { ascending: tab.id === "pendentes" })
    .limit(100);
  let qAll = db.from("sale_release_requests").select("status, city");
  if (ids) {
    qList = qList.in("store_id", ids);
    qAll = qAll.in("store_id", ids);
  }
  const [{ data }, { data: all }] = await Promise.all([qList, qAll]);
  const reqs = (data ?? []) as unknown as Req[];

  const userIds = [...new Set(reqs.map((r) => r.user_id))];
  const { data: profiles } = userIds.length
    ? await db.from("profiles").select("id, full_name, whatsapp").in("id", userIds)
    : { data: [] as { id: string; full_name: string | null; whatsapp: string | null }[] };
  const who = new Map((profiles ?? []).map((p) => [p.id, p]));

  // cidades que mais pedem: sinal para virar área atendida
  const cityCount = new Map<string, number>();
  (all ?? []).forEach((r) => r.city && cityCount.set(r.city, (cityCount.get(r.city) ?? 0) + 1));
  const topCities = [...cityCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const countOf = (sts: readonly string[]) => (all ?? []).filter((r) => sts.includes(r.status)).length;

  return (
    <>
      <PageHeader
        title="Liberação de vendas"
        desc={
          <>
            Clientes com CEP fora da área. Combine pelo WhatsApp, defina o frete e libere.
            {scope.multi && <> · <b className="text-ink">🏬 {scope.current?.name ?? "Todas as lojas"}</b></>}
          </>
        }
      />
      <Flash ok={ok} erro={erro} />

      <div className="mb-4 flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-white p-1 sm:w-max">
        {TABS.map((t) => {
          const n = countOf(t.statuses);
          return (
            <Link
              key={t.id}
              href={`/admin/liberacoes?aba=${t.id}`}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-medium ${t.id === tab.id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
            >
              {t.label}
              {n > 0 && <span className="ml-1 opacity-70">({n})</span>}
            </Link>
          );
        })}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          {reqs.length === 0 && (
            <Card className="px-6 py-14 text-center text-muted">
              <div className="text-4xl">📍</div>
              <p className="mt-3 font-semibold text-ink">Nada por aqui.</p>
            </Card>
          )}

          {reqs.map((r) => {
            const p = who.get(r.user_id);
            const name = p?.full_name ?? "Cliente";
            const first = name.split(" ")[0];
            const subtotal = r.items.reduce((s, i) => s + i.unit_price_cents * i.quantity, 0);
            const where = r.city ? `${r.city}${r.state ? `/${r.state}` : ""}` : "cidade não identificada pelo CEP";
            const link = r.token ? `${origin}/checkout?liberacao=${r.token.token}` : null;
            const linkValid = r.token && !r.token.used_at && new Date(r.token.expires_at) > new Date();
            const releaseMsg =
              r.token && link
                ? `Olá ${first}! Aqui é da ${STORE.name}. Liberamos sua compra com entrega em ${where}` +
                  ` (frete ${r.token.delivery_fee_cents ? brl(r.token.delivery_fee_cents) : "grátis"}).` +
                  ` Finalize por este link até ${fmt(r.token.expires_at)}:\n${link}`
                : "";

            return (
              <Card key={r.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand to-[#ffb45c] text-xs font-bold uppercase text-white">
                      {name.slice(0, 2)}
                    </span>
                    <div>
                      <b>{name}</b>
                      {p?.whatsapp && <span className="text-sm text-muted"> · {maskPhone(p.whatsapp)}</span>}
                      <div className="text-sm">
                        CEP <b>{formatCep(r.cep)}</b> · {where} · <span className="text-muted">{ago(r.created_at)}</span>
                        {showStore && <span className="text-muted"> · 🏬 {storeName.get(r.store_id) ?? "loja"}</span>}
                      </div>
                    </div>
                  </div>
                  <Chip tone={r.status === "pending" ? "warn" : r.status === "released" ? "ok" : r.status === "used" ? "info" : "neutral"}>
                    {TABS.find((t) => (t.statuses as readonly string[]).includes(r.status))?.label ?? r.status}
                  </Chip>
                </div>

                <div className="mt-3 rounded-xl bg-bg px-4 py-3 text-sm">
                  {r.items.map((i, k) => (
                    <div key={k} className="flex justify-between gap-3 py-0.5">
                      <span>{i.quantity}x {i.name}</span>
                      <span className="text-muted">{brl(i.unit_price_cents * i.quantity)}</span>
                    </div>
                  ))}
                  <div className="mt-1 flex justify-between border-t border-line pt-1.5 font-semibold">
                    <span>Subtotal</span>
                    <span>{brl(subtotal)}</span>
                  </div>
                </div>

                {r.admin_note && <p className="mt-2 text-[13px] text-muted">📝 {r.admin_note}</p>}

                {/* pendente: liberar ou recusar */}
                {canWrite && (r.status === "pending" || r.status === "expired") && (
                  <form action={releaseSale.bind(null, r.id)} className="mt-3 grid gap-x-4 sm:grid-cols-2">
                    <Field label="Frete combinado (R$)" hint="Combine no WhatsApp antes. 0 = grátis.">
                      <MoneyInput name="fee" required placeholder="120,00" />
                    </Field>
                    <Field label="Observação interna">
                      <input name="note" placeholder="Ex.: entrega sábado de manhã" className={inputCls} />
                    </Field>
                    <div className="mt-4 flex flex-wrap gap-2 sm:col-span-2">
                      {p?.whatsapp && (
                        <a
                          href={waTo(p.whatsapp, `Olá ${first}! Aqui é da ${STORE.name}. Vi seu pedido com entrega em ${where}. Vamos ver se conseguimos atender?`)}
                          target="_blank"
                          rel="noopener"
                          className="inline-flex items-center rounded-full bg-[#25D366] px-3 py-1.5 text-[13px] font-semibold text-white"
                        >
                          💬 Abrir conversa
                        </a>
                      )}
                      <SubmitButton className={btn("primary", "sm")} pendingText="Liberando…">✔ Liberar venda</SubmitButton>
                      <Link
                        href={`/admin/areas?novo_cep=${r.cep}&nome=${encodeURIComponent(r.city ?? "")}`}
                        className={btn("ghost", "sm")}
                      >
                        + Incluir CEP nas áreas
                      </Link>
                    </div>
                  </form>
                )}

                {/* liberada: link para enviar */}
                {r.status === "released" && r.token && link && (
                  <div className="mt-3 rounded-xl border border-green/30 bg-green/5 p-3.5 text-sm">
                    <div>
                      Frete <b>{r.token.delivery_fee_cents ? brl(r.token.delivery_fee_cents) : "grátis"}</b> · link{" "}
                      {linkValid ? <>válido até <b>{fmt(r.token.expires_at)}</b></> : <b className="text-red">expirado</b>}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <input readOnly value={link} className={`${inputCls} font-mono text-xs`} />
                      <CopyButton text={link} className={btn("default", "sm")} />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p?.whatsapp && (
                        <a
                          href={waTo(p.whatsapp, releaseMsg)}
                          target="_blank"
                          rel="noopener"
                          className="inline-flex items-center rounded-full bg-[#25D366] px-3 py-1.5 text-[13px] font-semibold text-white"
                        >
                          💬 Enviar link no WhatsApp
                        </a>
                      )}
                      {canWrite && (
                        <details className="text-[13px]">
                          <summary className="cursor-pointer py-1.5 font-semibold text-muted">Mudar frete / gerar novo link</summary>
                          <form action={releaseSale.bind(null, r.id)} className="mt-2 flex gap-2">
                            <MoneyInput name="fee" required placeholder="novo frete" className="w-40" />
                            <SubmitButton className={btn("default", "sm")}>Gerar</SubmitButton>
                          </form>
                        </details>
                      )}
                    </div>
                  </div>
                )}

                {canWrite && ["pending", "released", "expired"].includes(r.status) && (
                  <details className="mt-3 text-[13px]">
                    <summary className="cursor-pointer font-semibold text-red">Recusar</summary>
                    <form action={refuseSale.bind(null, r.id)} className="mt-2 flex gap-2">
                      <input name="note" placeholder="Motivo (opcional, só interno)" className={inputCls} />
                      <SubmitButton confirm="Recusar esta solicitação?" className={btn("danger", "sm")}>Recusar</SubmitButton>
                    </form>
                  </details>
                )}
              </Card>
            );
          })}
        </div>

        <Card className="p-5 xl:sticky xl:top-6">
          <h3 className="font-display text-[15px] font-semibold">Cidades que mais pedem</h3>
          {topCities.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Ainda nenhuma.</p>
          ) : (
            <table className="mt-2 w-full text-sm">
              <tbody>
                {topCities.map(([c, n]) => (
                  <tr key={c} className="border-b border-line-2 last:border-0">
                    <td className="py-1.5">{c}</td>
                    <td className="py-1.5 text-right font-semibold">{n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Hint>Se uma cidade repete, vale cadastrar como área atendida com frete.</Hint>
        </Card>
      </div>
    </>
  );
}
