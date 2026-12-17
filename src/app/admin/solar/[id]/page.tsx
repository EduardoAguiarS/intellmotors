import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope, shortStoreName } from "@/lib/admin-store";
import { brl, fmtDate } from "@/lib/format";
import { formatWhatsapp } from "@/lib/stores";
import { waLink } from "@/lib/store";
import { SOLAR_CUSTOMER_TYPES, SOLAR_STATUS, answerText, type SolarAnswer, type SolarQuoteStatus } from "@/lib/solar";
import { Card, Chip, Flash, PageHeader, btn, inputCls, type Tone } from "@/components/admin/ui";
import { MoneyInput } from "@/components/admin/money-input";
import { proposalMargin } from "@/lib/solar-cost";
import { loadSolarMaterials } from "@/lib/solar-materials";
import { AttachmentsBlock } from "@/components/admin/attachments-block";
import { loadAttachments } from "@/lib/attachments";
import { PAY_WITH, payLabel } from "@/lib/sale-payment";
import { addSolarItem, applySuggestedProposal, assignSolar, refreshSolarParts, removeSolarItem, saveSolarDeal, setSolarInvoice, setSolarPayment, saveSolarNote, setSolarOwner, setSolarStatus } from "../actions";
import { sellersOf } from "@/lib/sellers";
import { PersonLink } from "@/components/admin/person-link";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";

export const metadata = { title: "Pedido de energia solar" };

const tone: Record<SolarQuoteStatus, Tone> = { new: "warn", analyzing: "info", sent: "info", won: "ok", lost: "neutral" };
const FLOW: SolarQuoteStatus[] = ["new", "analyzing", "sent", "won", "lost"];

export default async function SolarDetailPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; erro?: string }>;
}) {
  const me = await requirePermission("solar", "read");
  const { id } = await params;
  const { ok, erro } = await searchParams;
  const supabase = await createClient();
  const { data: q } = await supabase
    .from("solar_quotes")
    .select("*, store:stores(name)")
    .eq("id", id)
    .maybeSingle();
  if (!q) notFound();
  const scope = await getStoreScope(me.user_id);
  if (!canSeeStore(scope, q.store_id)) notFound();

  const writable = can(me, "solar", "write");
  // gestor troca o responsável (0066); depois de Fechado, só ele
  const canOwner = can(me, "solar", "assign_seller");
  const owners = canOwner ? await sellersOf(q.store_id) : [];
  // comissão do mês do fechamento já paga ao responsável atual (0076): trocar pede confirmação (vira ajuste)
  const closedMonth = q.closed_at ? new Date(q.closed_at).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7) : null;
  const ownerMonthPaid =
    canOwner && !!q.handled_by && !!closedMonth &&
    !!(await createServiceClient().from("commission_payouts").select("*", { count: "exact", head: true }).eq("user_id", q.handled_by).eq("month", closedMonth)).count;
  const sb = createServiceClient();
  // peças do kit (0064): o que o pedido precisa, o que foi reservado e se já saiu na instalação
  const canCost = can(me, "costs", "read");
  const [{ data: partRows }, { data: kitList }] = await Promise.all([
    sb.from("solar_quote_parts").select("variant_id, needed, reserved, status, variant:product_variants(product:products(name))").eq("quote_id", q.id),
    sb.from("products").select("id, name, active, category:categories(area, site_visible)").order("name"),
  ]);
  const kitParts = (partRows ?? []) as unknown as { variant_id: string; needed: number; reserved: number; status: string; variant: { product: { name: string } | null } | null }[];
  const kits = ((kitList ?? []) as unknown as { id: string; name: string; active: boolean | null; category: { area: string | null; site_visible: boolean | null } | null }[])
    .filter((k) => k.category?.area === "solar" && k.category.site_visible !== false && (k.active !== false || k.id === q.product_id));
  const kitName = kits.find((k) => k.id === q.product_id)?.name ?? null;
  // materiais do orçamento (0067): kit + peças avulsas, valor sugerido e opções com o estoque da loja do pedido
  const materials = await loadSolarMaterials(q.id, q.store_id, q.product_id, canCost);
  const installed = kitParts.some((p) => p.status === "baixado");
  const attachments = await loadAttachments("quote", q.id); // anexos da venda (0072)
  let partsCost: number | null = null;
  if (canCost && kitParts.some((p) => p.status === "baixado")) {
    const { data: movs } = await sb.from("inventory_movements").select("quantity, unit_cost_cents").eq("solar_quote_id", q.id).lt("quantity", 0);
    partsCost = (movs ?? []).reduce((n, m) => n + -m.quantity * (m.unit_cost_cents ?? 0), 0);
  }
  // conta de luz: link temporário (10 min), só depois de conferir permissão e loja
  const bill = q.bill_path ? (await sb.storage.from("solar-bills").createSignedUrl(q.bill_path, 600)).data?.signedUrl ?? null : null;
  const isPdf = !!q.bill_path?.endsWith(".pdf");
  const { data: handler } = q.handled_by
    ? await sb.from("staff_users").select("display_name").eq("user_id", q.handled_by).maybeSingle()
    : { data: null };

  const type = SOLAR_CUSTOMER_TYPES.find((t) => t.id === q.customer_type);
  const answers = (Array.isArray(q.answers) ? q.answers : []) as unknown as SolarAnswer[];
  const status = q.status as SolarQuoteStatus;
  const first = q.name.split(" ")[0];
  const storeName = (q as unknown as { store: { name: string } | null }).store?.name ?? "";

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            ☀️ Pedido {q.code} <Chip tone={tone[status]}>{SOLAR_STATUS[status].label}</Chip>
          </span>
        }
        desc={`Recebido em ${fmtDate(q.created_at, "")}${storeName ? ` · ${shortStoreName(storeName)}` : ""}${q.source === "painel" ? " · cadastrado pela equipe" : " · pelo site"}`}
        actions={
          <Link href="/admin/solar" className={btn("ghost", "sm")}>
            ← Todos os pedidos
          </Link>
        }
      />
      <Flash ok={ok} erro={erro} />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Cliente</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-[14px] sm:grid-cols-2">
              <div><dt className="text-muted">Nome</dt><dd className="font-semibold">{q.name}</dd></div>
              <div><dt className="text-muted">WhatsApp</dt><dd className="font-semibold">{q.whatsapp ? formatWhatsapp(q.whatsapp) : "removido (conta excluída)"}</dd></div>
              <div><dt className="text-muted">Cidade</dt><dd>{q.city}{q.state ? `/${q.state}` : ""}{q.cep ? ` · CEP ${q.cep.replace(/^(\d{5})(\d{3})$/, "$1-$2")}` : ""}</dd></div>
              <div><dt className="text-muted">E-mail</dt><dd>{q.email ?? "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-muted">Endereço da instalação</dt><dd>{q.address ?? "—"}</dd></div>
              <div><dt className="text-muted">Imóvel</dt><dd>{type ? `${type.icon} ${type.label}` : q.customer_type}</dd></div>
              <div><dt className="text-muted">Conta de luz</dt><dd>{[q.bill_value_cents ? brl(q.bill_value_cents) : null, q.bill_kwh ? `${q.bill_kwh} kWh/mês` : null].filter(Boolean).join(" · ") || (q.bill_path ? "ver o arquivo abaixo" : "não informada")}</dd></div>
            </dl>
            {q.whatsapp && <a
              href={waLink(`Olá, ${first}! Aqui é da ${storeName || "Intell"}, sobre o seu pedido de orçamento de energia solar ${q.code}.`, q.whatsapp)}
              target="_blank"
              rel="noopener"
              className="mt-4 inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1DA851]"
            >
              Chamar no WhatsApp
            </a>}
            {can(me, "agenda", "write") && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/admin/agenda/novo?lead=${q.id}&tipo=visita`} className={btn("default", "sm")}>🔎 Agendar visita técnica</Link>
                <Link href={`/admin/agenda/novo?lead=${q.id}&tipo=instalacao`} className={btn("default", "sm")}>📅 Agendar instalação</Link>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Conta de luz</h2>
            {bill ? (
              isPdf ? (
                <a href={bill} target="_blank" rel="noopener" className={`${btn("default", "sm")} mt-3`}>
                  📄 Abrir o PDF da conta ↗
                </a>
              ) : (
                <a href={bill} target="_blank" rel="noopener" className="mt-3 block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bill} alt="Conta de luz enviada pelo cliente" className="max-h-[520px] w-auto rounded-xl border border-line" />
                </a>
              )
            ) : (
              <p className="mt-2 text-[14px] text-muted">
                {q.bill_value_cents || q.bill_kwh
                  ? "O cliente não enviou a foto; informou o valor ou o consumo acima."
                  : "Sem foto e sem valor da conta. Peça ao cliente pelo WhatsApp."}
              </p>
            )}
            {bill && <p className="mt-2 text-[12px] text-muted">O link da conta vale por 10 minutos (arquivo privado). Recarregue a página para gerar outro.</p>}
          </Card>

          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Respostas</h2>
            {answers.length ? (
              <dl className="mt-3 space-y-2 text-[14px]">
                {answers.map((a) => (
                  <div key={a.question_id}>
                    <dt className="text-muted">{a.label}</dt>
                    <dd className="font-semibold">{answerText(a)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-[14px] text-muted">Sem respostas às perguntas.</p>
            )}
            {q.message && (
              <div className="mt-4 rounded-xl bg-bg p-3 text-[14px]">
                <span className="text-muted">Mensagem do cliente:</span>
                <p className="mt-1 whitespace-pre-wrap">{q.message}</p>
              </div>
            )}
          </Card>
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold">Materiais do orçamento</h2>
                <p className="mt-1 text-[12.5px] text-muted">
                  Kit e peças já cadastradas. A soma vira o valor sugerido (sem mão de obra) e, no Fechado, tudo é reservado no estoque.
                </p>
              </div>
              {can(me, "products", "write") && (
                <Link href="/admin/produtos/novo" target="_blank" className={btn("ghost", "sm")}>
                  + Cadastrar material ↗
                </Link>
              )}
            </div>
            <ul className="mt-3 divide-y divide-line-2 rounded-xl border border-line-2 text-[13.5px]">
              {kitName && (
                <li className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0"><b>{kitName}</b> <span className="text-muted">· kit</span></span>
                  <b className="shrink-0">{brl(materials.kitPriceCents)}</b>
                </li>
              )}
              {materials.items.map((i) => (
                <li key={i.variant_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span className="min-w-0">
                    {i.label} <span className="text-muted">· {i.quantity} × {brl(i.unit_price_cents)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <b>{brl(i.quantity * i.unit_price_cents)}</b>
                    {writable && !installed && (
                      <form action={removeSolarItem.bind(null, q.id, i.variant_id)}>
                        <button className="-my-2 inline-block py-2 text-[12.5px] font-medium text-red hover:underline">Tirar</button>
                      </form>
                    )}
                  </span>
                </li>
              ))}
              {!kitName && materials.items.length === 0 && (
                <li className="px-3 py-3 text-muted">Nenhum material ainda. Escolha o kit em Valores da venda e/ou adicione peças abaixo.</li>
              )}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[13.5px]">
              <span>
                Valor sugerido (materiais, sem mão de obra): <b>{brl(materials.suggestedCents)}</b>
              </span>
              {writable && materials.suggestedCents > 0 && (
                <form action={applySuggestedProposal.bind(null, q.id)}>
                  <button className={btn("default", "sm")}>Usar na proposta</button>
                </form>
              )}
            </div>
            {materials.cost && !installed && (() => {
              // pedido com valor fechado: a margem é sobre o fechado; antes disso, sobre a proposta
              const closed = q.closed_cents != null && q.closed_cents > 0;
              const margin = proposalMargin(closed ? q.closed_cents : q.proposal_cents, materials.cost.costCents);
              return (
                <p className="mt-2 text-[12.5px] text-muted">
                  Custo estimado do material: <b className="text-ink">{brl(materials.cost.costCents)}</b> (custo médio na loja do pedido)
                  {margin && (
                    <>
                      {" "}· margem {closed ? "do valor fechado" : "da proposta"}: <b className={margin.cents < 0 ? "text-red" : "text-green"}>{brl(margin.cents)}</b> ({margin.pct}%)
                    </>
                  )}
                  {materials.cost.missing > 0 && (
                    <span className="block text-amber-800">
                      {materials.cost.missing} item(ns) sem custo informado no estoque: o custo real será maior.
                    </span>
                  )}
                </p>
              );
            })()}
            {writable && !installed && (
              <form action={addSolarItem.bind(null, q.id)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_90px_140px_auto]">
                <select name="variant_id" required defaultValue="" className={inputCls} aria-label="Peça ou material">
                  <option value="" disabled>Peça ou material…</option>
                  {materials.options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label} — {o.available} em estoque — {brl(o.priceCents)}
                    </option>
                  ))}
                </select>
                <input name="quantity" type="number" min={1} step={1} defaultValue={1} required className={inputCls} aria-label="Quantidade" />
                <MoneyInput name="unit_price" placeholder="Preço do cadastro" />
                <button className={btn("dark", "sm")}>Adicionar</button>
              </form>
            )}
            {installed && <p className="mt-3 text-[12.5px] text-muted">A instalação já foi concluída: os materiais não mudam mais.</p>}
          </Card>
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Anexos</h2>
            <p className="mt-1 text-[12.5px] text-muted">Conta, contrato, comprovante de pagamento, assinatura do cliente na instalação…</p>
            {installed && !attachments.some((x) => x.kind === "assinatura") && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-medium text-amber-900">✍️ Instalação concluída e falta a assinatura do cliente.</p>
            )}
            <AttachmentsBlock target="quote" id={q.id} items={attachments} canEdit={writable} />
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Andamento</h2>
            <p className="mt-1 text-[13px] text-muted">Atendido por: <b className="text-ink">{q.handled_by ? <PersonLink id={q.handled_by} name={handler?.display_name ?? "Sem nome"} /> : "ninguém ainda"}</b></p>
            {writable ? (
              <>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {FLOW.map((s) => (
                    <form key={s} action={setSolarStatus.bind(null, q.id, s)}>
                      <button disabled={s === status} className={btn(s === status ? "dark" : "default", "sm")}>
                        {SOLAR_STATUS[s].label}
                      </button>
                    </form>
                  ))}
                </div>
                {canOwner && (
                  <form action={setSolarOwner.bind(null, q.id)} className="mt-3 flex gap-2">
                    <select name="handled_by" required defaultValue={q.handled_by ?? ""} className={`${inputCls} min-w-0 flex-1`}>
                      <option value="" disabled>Responsável…</option>
                      {owners.map((s) => (
                        <option key={s.user_id} value={s.user_id}>{s.name}</option>
                      ))}
                    </select>
                    {ownerMonthPaid ? (
                      <ConfirmSubmit message="A comissão deste mês já foi paga. A diferença entra como ajuste no próximo pagamento. Trocar mesmo assim?" className={btn("default", "sm")}>Trocar responsável</ConfirmSubmit>
                    ) : (
                      <button className={btn("default", "sm")}>Trocar responsável</button>
                    )}
                  </form>
                )}
                {q.handled_by !== me.user_id && !(q.status === "won" && q.handled_by) && (
                  <form action={assignSolar.bind(null, q.id)} className="mt-3">
                    <button className={btn("soft", "sm")}>Assumir este pedido</button>
                  </form>
                )}
              </>
            ) : (
              <p className="mt-3 text-[13px] text-muted">Seu cargo só pode ver os pedidos.</p>
            )}
          </Card>

          {(kitParts.length > 0 || kitName || materials.items.length > 0) && (
            <Card className="p-5">
              <h2 className="text-[15px] font-semibold">Reserva no estoque</h2>
              <p className="mt-1 text-[12.5px] text-muted">
                {kitName && <>Kit: <b className="text-ink">{kitName}</b>. </>}
                Kit e materiais do orçamento: reservados ao fechar a venda; saem do estoque quando a instalação é concluída na Agenda.
              </p>
              {kitParts.length === 0 ? (
                <p className="mt-3 text-[13px] text-muted">Nada reservado ainda: o kit e os materiais são reservados quando o pedido vira Fechado.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-[13.5px]">
                  {kitParts.map((p) => {
                    const falta = p.status === "reservado" ? p.needed - p.reserved : 0;
                    return (
                      <li key={p.variant_id} className="rounded-xl bg-bg px-3 py-2">
                        <b className="block">{p.variant?.product?.name ?? "Peça"}</b>
                        <span className="text-muted">
                          precisa {p.needed}
                          {p.status === "reservado" ? ` · reservado ${p.reserved}` : ""}
                        </span>{" "}
                        {p.status === "baixado" ? (
                          <Chip tone="ok">Saiu na instalação</Chip>
                        ) : p.status === "liberado" ? (
                          <Chip tone="neutral">Reserva devolvida</Chip>
                        ) : falta > 0 ? (
                          <Chip tone="bad">Faltam {falta}</Chip>
                        ) : (
                          <Chip tone="info">Reservado</Chip>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {writable && status === "won" && !installed && (
                <form action={refreshSolarParts.bind(null, q.id)} className="mt-3">
                  <button className={btn("default", "sm")}>🔄 Verificar estoque e reservar</button>
                  <span className="mt-1 block text-[12px] text-muted">A reserva se completa sozinha quando o material entra no estoque. Use se algo ficou para trás.</span>
                </form>
              )}
              {partsCost != null && (
                <p className="mt-3 rounded-xl bg-green/10 px-3.5 py-2.5 text-[13.5px]">
                  Custo das peças: <b>{brl(partsCost)}</b>
                  {q.closed_cents != null && q.closed_cents > 0 && (
                    <>
                      {" "}· Lucro bruto:{" "}
                      <b className={q.closed_cents - partsCost < 0 ? "text-red" : "text-green"}>{brl(q.closed_cents - partsCost)}</b>{" "}
                      ({Math.round(((q.closed_cents - partsCost) / q.closed_cents) * 100)}%)
                    </>
                  )}
                </p>
              )}
            </Card>
          )}

          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Valores da venda</h2>
            <a href={`/proposta/solar/${q.id}`} target="_blank" rel="noopener" className={`${btn("default", "sm")} mt-2`}>
              📄 Proposta (PDF)
            </a>
            <p className="mt-1 text-[12.5px] text-muted">Alimentam o relatório de energia solar. Informar o valor fechado marca o pedido como Fechado.</p>
            {status === "won" && q.closed_cents != null && (
              <p className="mt-3 rounded-xl bg-green/10 px-3.5 py-2.5 text-[13.5px] font-semibold text-green">
                ✅ Fechado por {brl(q.closed_cents)}{q.closed_at ? ` em ${fmtDate(q.closed_at, "")}` : ""}
              </p>
            )}
            <form action={saveSolarDeal.bind(null, q.id)} className="mt-3 space-y-3">
              <label className="block">
                <span className="mb-1 block text-[13px] font-semibold text-ink-2">Kit vendido</span>
                <select name="product_id" defaultValue={q.product_id ?? ""} disabled={!writable} className={inputCls}>
                  <option value="">Sem kit (projeto sob medida)</option>
                  {kits.map((k) => (
                    <option key={k.id} value={k.id}>{k.name}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[13px] font-semibold text-ink-2">Proposta (R$)</span>
                  <MoneyInput name="proposal_value" placeholder="0,00" defaultCents={q.proposal_cents} disabled={!writable} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[13px] font-semibold text-ink-2">Potência (kWp)</span>
                  <input name="system_kwp" inputMode="decimal" pattern="[0-9]{1,5}([,.][0-9]{1,2})?" title="Número em kWp, ex.: 5,4" placeholder="5,4" defaultValue={q.system_kwp != null ? String(q.system_kwp).replace(".", ",") : ""} disabled={!writable} className={inputCls} />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[13px] font-semibold text-ink-2">Valor fechado (R$)</span>
                <MoneyInput name="closed_value" placeholder="Só quando fechar" defaultCents={q.closed_cents} disabled={!writable} />
              </label>
              {status === "lost" && (
                <label className="block">
                  <span className="mb-1 block text-[13px] font-semibold text-ink-2">Motivo de não fechar</span>
                  <input name="lost_reason" maxLength={300} placeholder="Ex.: achou caro, fechou com outra empresa" defaultValue={q.lost_reason ?? ""} disabled={!writable} className={inputCls} />
                </label>
              )}
              {writable && <button className={btn("dark", "sm")}>Salvar valores</button>}
            </form>
            {status === "won" && (
              <div className="mt-4 border-t border-line-2 pt-4">
                <h3 className="text-[13px] font-semibold text-ink-2">Pagamento</h3>
                {q.paid_with && <p className="mt-1 text-[13.5px]">Forma: <b>{payLabel(q.paid_with, q.paid_installments)}</b></p>}
                {(writable || q.invoice_number) && (
                  <form action={setSolarInvoice.bind(null, q.id)} className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
                    <span className="text-muted">Nota fiscal nº</span>
                    {writable ? (
                      <>
                        <input name="invoice_number" defaultValue={q.invoice_number ?? ""} placeholder="se houver" maxLength={60} className={`${inputCls} w-36`} aria-label="Número da nota fiscal" />
                        <button className={btn("default", "sm")}>Salvar</button>
                      </>
                    ) : (
                      <b>{q.invoice_number}</b>
                    )}
                  </form>
                )}
                {writable && (
                <form action={setSolarPayment.bind(null, q.id)} className="mt-3 grid grid-cols-2 gap-2">
                  <select name="paid_with" required defaultValue={q.paid_with ?? ""} className={`${inputCls} col-span-2`} aria-label="Forma de pagamento">
                    <option value="" disabled>Forma de pagamento…</option>
                    {PAY_WITH.filter((p) => !p.hidden).map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                  <select name="installments" defaultValue={String(q.paid_installments ?? 1)} className={inputCls} aria-label="Parcelas">
                    <option value="1">À vista</option>
                    {Array.from({ length: 47 }, (_, i) => i + 2).map((n) => (
                      <option key={n} value={n}>{n}x</option>
                    ))}
                  </select>
                  <button className={btn("default", "sm")}>Salvar pagamento</button>
                </form>
                )}
                {q.closed_cents != null && (
                  <a href={`/recibo/solar/${q.id}`} target="_blank" rel="noopener" className={`${btn("default", "sm")} mt-3`}>
                    🧾 Recibo
                  </a>
                )}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Anotação interna</h2>
            <p className="mt-1 text-[12.5px] text-muted">Só a equipe vê. Ex.: valor do orçamento enviado, data da visita, motivo de não fechar.</p>
            <form action={saveSolarNote.bind(null, q.id)} className="mt-3">
              <textarea name="admin_note" rows={6} maxLength={4000} defaultValue={q.admin_note ?? ""} disabled={!writable} className={inputCls} />
              {writable && <button className={`${btn("dark", "sm")} mt-2`}>Salvar anotação</button>}
            </form>
          </Card>

          <p className="px-1 text-[12px] text-muted">
            Aceite da privacidade: versão {q.legal_version ?? "—"}. Atualizado em {fmtDate(q.updated_at, "")}.
          </p>
        </div>
      </div>
    </>
  );
}
