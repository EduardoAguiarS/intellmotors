import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { brl, centsToInput } from "@/lib/format";
import { formatCep } from "@/lib/cep";
import { digits } from "@/lib/validators";
import { STORE } from "@/lib/store";
import { Card, Chip, Field, Flash, Hint, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { MoneyInput } from "@/components/admin/money-input";
import { saveArea } from "./actions";
import { getStoreScope, storeFilterIds } from "@/lib/admin-store";
import { Authorship, ChangeHistory } from "@/components/admin/authorship";

export const metadata = { title: "Áreas atendidas" };

type Area = {
  id: string;
  name: string;
  cep_start: string;
  cep_end: string;
  delivery_fee_cents: number;
  free_above_cents: number | null;
  active: boolean | null;
  store_id: string;
  store: { name: string } | null;
};

type Props = { searchParams: Promise<{ editar?: string; testar?: string; ok?: string; erro?: string; novo_cep?: string; nome?: string }> };

export default async function AreasPage({ searchParams }: Props) {
  const staff = await requirePermission("areas", "read");
  const canWrite = can(staff, "areas", "write");
  const { editar, testar, ok, erro, novo_cep, nome } = await searchParams;
  // vindo de "Liberação de vendas → + Incluir CEP nas áreas"
  const prefillCep = novo_cep && digits(novo_cep).length === 8 ? formatCep(novo_cep) : "";
  const supabase = await createClient();
  // multiloja: áreas da loja escolhida no seletor (null = todas)
  const scope = await getStoreScope(staff.user_id);
  const storeIds = storeFilterIds(scope);
  const showStore = scope.multi && !scope.current;
  const principal = scope.stores.find((s) => s.is_default) ?? scope.stores[0];
  // loja do teste de CEP e da área nova: a escolhida, ou a principal em "Todas"
  const targetStore = scope.current ?? principal;

  let areasQuery = supabase
    .from("service_areas")
    .select("id, name, cep_start, cep_end, delivery_fee_cents, free_above_cents, active, store_id, store:stores(name)")
    .order("cep_start");
  if (storeIds) areasQuery = areasQuery.in("store_id", storeIds);
  const { data } = await areasQuery;
  const areas = (data ?? []) as unknown as Area[];
  const editing = areas.find((a) => a.id === editar) ?? null;

  // testar CEP: usa a mesma função do checkout, nas áreas da loja escolhida
  let test: { cep: string; area: Area | null } | null = null;
  if (testar && digits(testar).length === 8) {
    const { data: found } = await supabase.rpc("find_service_area", { p_cep: digits(testar), p_store: targetStore?.id });
    const a = found as Area | null;
    test = { cep: formatCep(testar), area: a?.id ? a : null };
  }

  return (
    <>
      <PageHeader
        title="Áreas atendidas"
        desc={
          scope.multi ? (
            <>
              Cada loja tem as próprias áreas · <b className="text-ink">🏬 {scope.current?.name ?? "Todas as lojas"}</b>
              <span className="mt-1 block text-xs">
                No site, o checkout usa as áreas da loja escolhida pelo cliente; se ela não entrega no CEP e outra loja do site entrega, o
                site oferece comprar nela. Com duas áreas no mesmo CEP, vale a faixa mais específica.
              </span>
            </>
          ) : (
            "CEP fora destas faixas não finaliza a compra: vai para “Liberação de vendas”."
          )
        }
        actions={canWrite && <Link href="/admin/areas#formulario" className={btn(editing ? "primary" : "default", "sm")}>+ Nova área</Link>}
      />
      <Flash ok={ok} erro={erro} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_420px]">
        <Card>
          <div className="overflow-x-auto">
            <table className="rtable w-full text-sm">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-3 font-semibold">Região</th>
                  <th className="px-4 py-3 font-semibold">CEPs</th>
                  <th className="px-4 py-3 font-semibold">Entrega</th>
                  <th className="px-4 py-3 font-semibold">Grátis acima de</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {areas.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-muted">
                      Nenhuma área cadastrada {scope.current ? `para ${scope.current.name}` : ""} ainda.
                    </td>
                  </tr>
                )}
                {areas.map((a) => (
                  <tr key={a.id} className={`border-t border-line-2 ${a.id === editar ? "bg-brand-50" : ""} ${a.active ? "" : "text-muted"}`}>
                    <td data-main className="px-4 py-3 font-semibold">
                      {a.name}
                      {showStore && a.store && <span className="block text-xs font-normal text-muted">🏬 {a.store.name}</span>}
                    </td>
                    <td data-label="CEPs" className="whitespace-nowrap px-4 py-3">
                      {a.cep_start === a.cep_end ? formatCep(a.cep_start) : `${formatCep(a.cep_start)} a ${formatCep(a.cep_end)}`}
                    </td>
                    <td data-label="Entrega" className="px-4 py-3">
                      {a.delivery_fee_cents === 0 ? <Chip tone="ok">Grátis</Chip> : brl(a.delivery_fee_cents)}
                    </td>
                    <td data-label="Grátis acima de" className="px-4 py-3">{a.free_above_cents != null ? brl(a.free_above_cents) : <span className="text-muted">—</span>}</td>
                    <td data-label="Status" className="px-4 py-3"><Chip tone={a.active ? "ok" : "neutral"}>{a.active ? "Ativa" : "Inativa"}</Chip></td>
                    <td data-actions className="px-4 py-3 text-right">
                      <Link href={`/admin/areas?editar=${a.id}#formulario`} className={btn("default", "sm")}>{canWrite ? "Editar" : "Ver"}</Link>
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-line-2 text-muted">
                  <td data-main className="px-4 py-3">🏬 Retirada na loja</td>
                  <td data-label="CEPs" className="px-4 py-3">qualquer CEP</td>
                  <td data-label="Entrega" className="px-4 py-3"><Chip tone="ok">Grátis</Chip></td>
                  <td data-label="Endereço" colSpan={3} className="px-4 py-3 text-xs">
                    {!scope.multi || targetStore?.is_default ? STORE.address : <Link href="/admin/lojas" className="underline">endereço em Lojas</Link>}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>

        <div id="formulario" className="scroll-mt-24 space-y-5 xl:sticky xl:top-6">
          <Card className="p-5 sm:p-6">
            <form action={saveArea.bind(null, editing?.id ?? null)} key={editing?.id ?? "nova"}>
              <fieldset disabled={!canWrite}>
                <Section first title={editing ? `Editar: ${editing.name}` : "Nova área"}>
                  {scope.multi && (
                    <Field label="Loja" required hint="Qual loja entrega nesta região.">
                      <select name="store_id" defaultValue={editing?.store_id ?? targetStore?.id} className={inputCls}>
                        {scope.stores.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <Field label="Nome da região" required hint="O cliente vê: “Entregamos em Álvares Machado”.">
                    <input name="name" required defaultValue={editing?.name ?? nome ?? ""} placeholder="Ex.: Álvares Machado" className={inputCls} />
                  </Field>
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <Field label="CEP inicial" required>
                      <input name="cep_start" required defaultValue={editing ? formatCep(editing.cep_start) : prefillCep} placeholder="19160-000" className={inputCls} />
                    </Field>
                    <Field label="CEP final" hint="CEP único: repita o inicial ou deixe em branco.">
                      <input name="cep_end" defaultValue={editing ? formatCep(editing.cep_end) : prefillCep} placeholder="19169-999" className={inputCls} />
                    </Field>
                    <Field label="Taxa de entrega (R$)" hint="0 = grátis.">
                      <MoneyInput name="fee" defaultCents={editing ? editing.delivery_fee_cents : null} placeholder="0,00" />
                    </Field>
                    <Field label="Grátis acima de (R$)" hint="Valor dos produtos, já com cupom. Vazio = não usa.">
                      <MoneyInput name="free_above" defaultCents={editing?.free_above_cents ?? null} placeholder="ex.: 1.000,00" />
                    </Field>
                  </div>
                  <div className="mt-5">
                    <Toggle name="active" defaultChecked={editing ? editing.active !== false : true} label="Área ativa" hint="Inativa: o CEP passa a cair em “Liberação de vendas”." />
                  </div>
                </Section>
                {canWrite && (
                  <div className="mt-6 flex gap-2">
                    <SubmitButton className={btn("primary")}>{editing ? "Salvar área" : "Criar área"}</SubmitButton>
                    {editing && <Link href="/admin/areas" className={btn("ghost")}>Cancelar</Link>}
                  </div>
                )}
              </fieldset>
            </form>
            {editing && (
              <div className="mt-6 space-y-3 border-t border-line-2 pt-4">
                <Authorship table="service_areas" id={editing.id} />
                <ChangeHistory sources={[{ table: "service_areas", keys: [editing.id] }]} />
              </div>
            )}
          </Card>

          <Card className="p-6">
            <Section
              first
              title="Testar CEP"
              desc={scope.multi ? `Mostra qual área da ${targetStore?.name ?? "loja"} atende o CEP.` : "Mostra qual área atende o CEP, como no checkout."}
            >
              <form className="mt-3 flex gap-2">
                {editar && <input type="hidden" name="editar" value={editar} />}
                <input name="testar" defaultValue={testar ?? ""} placeholder="00000-000" inputMode="numeric" className={inputCls} />
                <button className={btn("dark", "sm")}>Testar</button>
              </form>
              {test && (
                <p className={`mt-3 rounded-xl px-3 py-2.5 text-[13px] ${test.area ? "bg-green/10 text-[#0f5132]" : "bg-red/10 text-[#7a1f23]"}`}>
                  {test.area ? (
                    <>
                      ✔ {test.cep} → <b>{test.area.name}</b> · {test.area.delivery_fee_cents ? brl(test.area.delivery_fee_cents) : "grátis"}
                      {test.area.free_above_cents != null && ` · grátis acima de ${brl(test.area.free_above_cents)}`}
                    </>
                  ) : (
                    <>✗ {test.cep} está <b>fora de todas as áreas ativas</b>: vai para Liberação de vendas.</>
                  )}
                </p>
              )}
              <Hint>Se dois cadastros cobrem o mesmo CEP, vale a faixa mais estreita (a mais específica).</Hint>
            </Section>
          </Card>
        </div>
      </div>
    </>
  );
}
