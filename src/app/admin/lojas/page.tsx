import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatCep } from "@/lib/cep";
import { STORE_COLUMNS, formatCnpj, formatWhatsapp, storeAddress, type Store } from "@/lib/stores";
import { Card, Chip, Field, Flash, Hint, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { saveStore } from "./actions";
import { Authorship, ChangeHistory } from "@/components/admin/authorship";

export const metadata = { title: "Lojas" };

type Row = Store & { areas: { count: number }[] };

type Props = { searchParams: Promise<{ editar?: string; ok?: string; erro?: string }> };

export default async function LojasPage({ searchParams }: Props) {
  const staff = await requirePermission("stores", "read");
  const canWrite = can(staff, "stores", "write");
  const { editar, ok, erro } = await searchParams;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("stores")
    .select(`${STORE_COLUMNS}, areas:service_areas(count)`)
    .order("sort_order")
    .order("name");
  const stores = (data ?? []) as unknown as Row[];
  const editing = stores.find((s) => s.id === editar) ?? null;

  return (
    <>
      <PageHeader
        title="Lojas"
        desc="Cada loja tem endereço, WhatsApp, horário, estoque, áreas de entrega e equipe próprios. “Vende pelo site” coloca a loja para o cliente escolher no site."
        actions={canWrite && <Link href="/admin/lojas#formulario" className={btn(editing ? "primary" : "default", "sm")}>+ Nova loja</Link>}
      />
      <Flash ok={ok} erro={erro ?? error?.message} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_440px]">
        <Card>
          <div className="overflow-x-auto">
            <table className="rtable w-full text-sm">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-3 font-semibold">Loja</th>
                  <th className="px-4 py-3 font-semibold">WhatsApp</th>
                  <th className="px-4 py-3 font-semibold">Horário</th>
                  <th className="px-4 py-3 font-semibold">Áreas</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {stores.map((s) => (
                  <tr key={s.id} className={`border-t border-line-2 align-top ${s.id === editar ? "bg-brand-50" : ""} ${s.active ? "" : "text-muted"}`}>
                    <td data-main className="px-4 py-3">
                      <b className="block text-ink">🏬 {s.name}</b>
                      <span className="text-xs text-muted">{storeAddress(s)}</span>
                    </td>
                    <td data-label="WhatsApp" className="whitespace-nowrap px-4 py-3">
                      {s.whatsapp ? (
                        <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener" className="font-medium text-brand-700 hover:underline">
                          {formatWhatsapp(s.whatsapp)}
                        </a>
                      ) : "—"}
                    </td>
                    <td data-label="Horário" className="px-4 py-3">{s.hours ?? <span className="text-muted">—</span>}</td>
                    <td data-label="Áreas" className="px-4 py-3">
                      {s.areas?.[0]?.count ?? 0}
                    </td>
                    <td data-label="Status" className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {s.is_default && <Chip tone="dark">Principal</Chip>}
                        <Chip tone={s.active ? "ok" : "neutral"}>{s.active ? "Ativa" : "Inativa"}</Chip>
                        {s.active && <Chip tone={s.online ? "info" : "neutral"}>{s.online ? "No site" : "Fora do site"}</Chip>}
                        {s.pickup_enabled && <Chip tone="neutral">Retirada</Chip>}
                        {s.segment === "solar" && <Chip tone="warn">☀️ Só solar</Chip>}
                        {s.segment === "mobilidade" && <Chip tone="info">🛵 Só mobilidade</Chip>}
                      </div>
                    </td>
                    <td data-actions className="px-4 py-3 text-right">
                      <Link href={`/admin/lojas?editar=${s.id}#formulario`} className={btn("default", "sm")}>{canWrite ? "Editar" : "Ver"}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div id="formulario" className="scroll-mt-24 xl:sticky xl:top-6">
          <Card className="p-5 sm:p-6">
            <form action={saveStore.bind(null, editing?.id ?? null)} key={editing?.id ?? "nova"}>
              <fieldset disabled={!canWrite}>
                <Section first title={editing ? `Editar: ${editing.name}` : "Nova loja"}>
                  <Field label="Nome da loja" required hint="Como o cliente vê: “Intell Assis”.">
                    <input name="name" required defaultValue={editing?.name ?? ""} placeholder="Ex.: Intell Assis" className={inputCls} />
                  </Field>
                  <div className="grid gap-x-4 sm:grid-cols-[1fr_90px]">
                    <Field label="Cidade" required>
                      <input name="city" required defaultValue={editing?.city ?? ""} placeholder="Assis" className={inputCls} />
                    </Field>
                    <Field label="UF" required>
                      <input name="state" required maxLength={2} defaultValue={editing?.state ?? "SP"} className={`${inputCls} uppercase`} />
                    </Field>
                  </div>
                </Section>

                <Section title="Endereço" desc="Aparece para o cliente na retirada e no rodapé quando a loja estiver selecionada.">
                  <div className="grid gap-x-4 sm:grid-cols-[1fr_110px]">
                    <Field label="Rua">
                      <input name="street" defaultValue={editing?.street ?? ""} placeholder="Av. Tiradentes" className={inputCls} />
                    </Field>
                    <Field label="Número">
                      <input name="number" defaultValue={editing?.number ?? ""} placeholder="646" className={inputCls} />
                    </Field>
                    <Field label="Bairro">
                      <input name="district" defaultValue={editing?.district ?? ""} className={inputCls} />
                    </Field>
                    <Field label="CEP">
                      <input name="cep" inputMode="numeric" defaultValue={editing?.cep ? formatCep(editing.cep) : ""} placeholder="00000-000" className={inputCls} />
                    </Field>
                  </div>
                  <Field
                    label="Posição no mapa"
                    hint="Opcional. No Google Maps, clique com o botão direito no ponto exato da loja e clique nos números do topo do menu (eles são copiados). Cole aqui. Usada em “Usar minha localização” e no mapa da página da loja."
                  >
                    <input
                      name="location"
                      inputMode="decimal"
                      defaultValue={editing?.latitude != null && editing?.longitude != null ? `${editing.latitude}, ${editing.longitude}` : ""}
                      placeholder="-21.87324, -51.84391"
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Complemento">
                    <input name="complement" defaultValue={editing?.complement ?? ""} placeholder="Ex.: sala 2, ao lado do posto" className={inputCls} />
                  </Field>
                </Section>

                <Section title="Contato e horário">
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <Field label="WhatsApp" required hint="Para onde vão as conversas dos clientes desta loja.">
                      <input name="whatsapp" required inputMode="tel" defaultValue={editing?.whatsapp ? formatWhatsapp(editing.whatsapp) : ""} placeholder="(18) 99766-4152" className={inputCls} />
                    </Field>
                    <Field label="WhatsApp de energia solar" hint="Opcional. Vazio = a área solar usa o WhatsApp acima.">
                      <input name="whatsapp_solar" inputMode="tel" defaultValue={editing?.whatsapp_solar ? formatWhatsapp(editing.whatsapp_solar) : ""} placeholder="(18) 99164-7272" className={inputCls} />
                    </Field>
                    <Field label="Telefone fixo" hint="Opcional.">
                      <input name="phone" inputMode="tel" defaultValue={editing?.phone ?? ""} placeholder="(18) 3271-0000" className={inputCls} />
                    </Field>
                  </div>
                  <Field label="Horário de funcionamento">
                    <input name="hours" maxLength={120} defaultValue={editing?.hours ?? ""} placeholder="Seg–Sex 8h–18h · Sáb 8h–12h" className={inputCls} />
                  </Field>
                  <Field label="CNPJ" hint="Opcional. Sai no recibo da venda.">
                    <input name="cnpj" inputMode="numeric" defaultValue={editing?.cnpj ? formatCnpj(editing.cnpj) : ""} placeholder="00.000.000/0000-00" className={inputCls} />
                  </Field>
                  <Field label="Razão social" hint="Sai no cabeçalho do recibo. Vazio: usa o nome da loja.">
                    <input name="legal_name" maxLength={120} defaultValue={editing?.legal_name ?? ""} placeholder="Intellsolar Motors" className={inputCls} />
                  </Field>
                  <Field label="Inscrição estadual" hint="Opcional. Sai no recibo.">
                    <input name="state_reg" maxLength={20} defaultValue={editing?.state_reg ?? ""} placeholder="563111602119" className={inputCls} />
                  </Field>
                </Section>

                <Section title="Funcionamento">
                  <div className="space-y-4">
                    <div className="grid gap-x-4 sm:grid-cols-2">
                      <Field
                        label="Irradiação da cidade (kWh/m² por dia)"
                        hint="Opcional. Consulte o município no CRESESB SunData (cresesb.cepel.br). Usada na produção estimada dos kits."
                      >
                        <input name="solar_irradiance" inputMode="decimal" placeholder="5,30" defaultValue={editing?.solar_irradiance != null ? String(editing.solar_irradiance).replace(".", ",") : ""} className={inputCls} />
                      </Field>
                      <Field
                        label="Geração medida (kWh por kWp por mês)"
                        hint="Opcional e mais precisa: média dos sistemas que a loja instalou (app dos inversores). Tem prioridade."
                      >
                        <input name="solar_yield" inputMode="decimal" placeholder="125" defaultValue={editing?.solar_yield_kwh_kwp != null ? String(editing.solar_yield_kwh_kwp).replace(".", ",") : ""} className={inputCls} />
                      </Field>
                    </div>
                    {editing?.is_default ? (
                      <>
                        <input type="hidden" name="segment" value="ambos" />
                        <Hint>A loja principal atende <b>mobilidade e energia solar</b>.</Hint>
                      </>
                    ) : (
                      <Field
                        label="O que esta loja atende"
                        hint="Só uma área: no site, a loja só aparece para quem procura essa área (ex.: cidade com loja só de energia solar)."
                      >
                        <select name="segment" defaultValue={editing?.segment ?? "ambos"} className={inputCls}>
                          <option value="ambos">Mobilidade e energia solar</option>
                          <option value="mobilidade">Só mobilidade elétrica</option>
                          <option value="solar">Só energia solar</option>
                        </select>
                      </Field>
                    )}
                    <Toggle
                      name="pickup_enabled"
                      defaultChecked={editing ? editing.pickup_enabled : true}
                      label="Retirada na loja"
                      hint="O cliente pode escolher buscar o pedido aqui."
                    />
                    {editing?.is_default ? (
                      <>
                        {/* a principal fica sempre ativa e no site: os campos vão marcados e escondidos */}
                        <input type="hidden" name="active" value="on" />
                        <input type="hidden" name="online" value="on" />
                        <Hint>
                          Esta é a <b>loja principal</b>: recebe tudo o que não indica outra loja, fica sempre ativa e vende sempre pelo site
                          (é a loja de quem ainda não escolheu uma).
                        </Hint>
                      </>
                    ) : (
                      <>
                        <Toggle
                          name="active"
                          defaultChecked={editing ? editing.active : true}
                          label="Loja ativa"
                          hint="Inativa: some do site e não recebe pedidos novos. Os pedidos antigos continuam no painel."
                        />
                        <Toggle
                          name="online"
                          defaultChecked={editing ? editing.online : false}
                          label="Vende pelo site"
                          hint="Ligado: o cliente pode escolher esta loja no site (“Sua loja”), ver o estoque dela e comprar com entrega ou retirada dela. Ligue depois de dar entrada no estoque e cadastrar as áreas de entrega."
                        />
                      </>
                    )}
                  </div>
                </Section>

                {canWrite && (
                  <div className="mt-6 flex gap-2">
                    <SubmitButton className={btn("primary")}>{editing ? "Salvar loja" : "Criar loja"}</SubmitButton>
                    {editing && <Link href="/admin/lojas" className={btn("ghost")}>Cancelar</Link>}
                  </div>
                )}
              </fieldset>
            </form>
            {editing && (
              <div className="mt-6 space-y-3 border-t border-line-2 pt-4">
                <Authorship table="stores" id={editing.id} />
                <ChangeHistory sources={[{ table: "stores", keys: [editing.id] }]} />
              </div>
            )}
          </Card>
          <p className="mt-3 flex gap-1.5 text-xs text-muted">
            <span>💡</span>
            <span>
              Loja nova começa com estoque zerado, sem áreas de entrega e fora do site. Para abrir: escolha a loja no seletor do painel, dê entrada no
              estoque, cadastre as áreas atendidas, dê acesso à equipe dela (Equipe e cargos) e ligue “Vende pelo site”.
            </span>
          </p>
        </div>
      </div>
    </>
  );
}
