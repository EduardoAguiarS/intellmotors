import { PART_KINDS, SOLAR_SOURCE, kitQty, partSpecRows, partSummary, partWarranty, regionalProduction } from "@/lib/kit";
import type { KitPart } from "@/lib/kit-public";

/*
 * Página do kit solar (25/11/2026, referência: prints e meugerador.com.br): o que vem no kit, produção estimada
 * por região, ficha de cada peça e por que comprar. Tudo vem da composição do kit (kit_items) e da ficha das peças.
 */
export function KitDetails({
  parts, kwp, local = null, highlightRegion = null,
}: {
  parts: KitPart[];
  kwp: number;
  local?: { place: string; kwh: number; source: string } | null;
  highlightRegion?: string | null;
}) {
  if (!parts.length) return null;
  const regions = regionalProduction(kwp);
  const hasStructure = parts.some((p) => p.kind === "estrutura");
  const kindOf = (p: KitPart) => PART_KINDS.find((k) => k.id === p.kind);
  const detailed = parts.filter((p) => p.image || p.description || partSpecRows(p.kind, p.specs).length);
  const panel = parts.find((p) => p.kind === "placa");
  const inverter = parts.find((p) => p.kind === "inversor");
  const warranties = [
    inverter && partWarranty("inversor", inverter.specs) ? `Inversor: ${partWarranty("inversor", inverter.specs)?.replace("Garantia de ", "")}` : "",
    panel && partWarranty("placa", panel.specs) ? `Placas: ${partWarranty("placa", panel.specs)}` : "",
  ].filter(Boolean);

  const why = [
    { icon: "🔧", title: "Instalação pela nossa equipe", text: "Visita técnica, projeto e instalação completa feitos pela equipe da loja." },
    { icon: "💬", title: "Atendimento pelo WhatsApp", text: "Tire dúvidas e combine o pagamento direto com o vendedor." },
    { icon: "🛡️", title: "Garantia de fábrica", text: warranties.length ? warranties.join(" · ") : "Cada componente com a garantia do fabricante." },
    { icon: "🛠️", title: "Assistência técnica própria", text: "Manutenção e suporte depois da instalação, com quem instalou." },
  ];

  return (
    <section className="mt-5 space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-[28px] bg-white p-6 sm:p-9">
          <h2 className="font-display text-[24px] font-semibold">O que vem no kit</h2>
          <p className="mt-1 text-[14px] text-muted">Componentes inclusos na sua compra</p>
          <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-line">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#14161A] text-left text-white">
                  <th className="px-4 py-3 font-semibold">Componente</th>
                  <th className="w-24 px-4 py-3 text-center font-semibold">Qtd</th>
                </tr>
              </thead>
              <tbody>
                {parts.map((p) => {
                  const sub = partSummary(p.kind, p.specs);
                  return (
                    <tr key={p.id} className="border-t border-line-2">
                      <td className="px-4 py-3">
                        <b className="block font-semibold">{p.name}</b>
                        {sub && <span className="text-[12.5px] text-muted">{sub}</span>}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold">{kitQty(p.quantity, p.unit)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!hasStructure && (
            <div className="mt-4 rounded-2xl bg-amber/15 p-4 text-[13.5px] text-ink">
              <b className="block">Estrutura de fixação não inclusa</b>
              Depende do tipo de telhado: a equipe indica a estrutura certa no orçamento.
            </div>
          )}
        </div>

        {regions.length > 0 && (
          <div className="rounded-[28px] bg-white p-6 sm:p-9">
            <h2 className="font-display text-[24px] font-semibold">Produção estimada por região</h2>
            <p className="mt-1 text-[14px] text-muted">Geração média mensal deste kit ({kwp.toLocaleString("pt-BR")} kWp)</p>
            {local && (
              <div className="mt-4 rounded-2xl bg-amber px-5 py-4 text-[#14161A]">
                <span className="block text-[12px] font-bold uppercase tracking-wider">Em {local.place}</span>
                <b className="font-display text-[32px] leading-none">{local.kwh.toLocaleString("pt-BR")}</b>
                <span className="ml-1 text-[13px] font-semibold">kWh/mês</span>
                <span className="mt-1 block text-[12px] opacity-80">{local.source}</span>
              </div>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {regions.map((r) => (
                <div key={r.id} className={`rounded-2xl bg-[#14161A] px-4 py-5 text-center text-white ${r.id === highlightRegion ? "ring-4 ring-amber" : ""}`}>
                  <span className="block text-[12px] font-semibold uppercase tracking-wider text-white/70">{r.name}</span>
                  <b className="mt-1 block font-display text-[28px] leading-none">{r.kwh.toLocaleString("pt-BR")}</b>
                  <span className="text-[11.5px] text-white/50">kWh/mês</span>
                </div>
              ))}
            </div>
            <p className="mt-4 rounded-2xl bg-amber/15 p-4 text-[13px] text-ink">
              Estimativa: potência × irradiação média × 30 dias × 80% de rendimento. Irradiação por região: {SOLAR_SOURCE}.
              A produção real varia com a cidade, a inclinação, a orientação do telhado e o sombreamento.
            </p>
          </div>
        )}
      </div>

      <p className="rounded-2xl border-l-4 border-sky-700 bg-sky-50 px-5 py-4 text-[13.5px] text-sky-950">
        ✓ <b>Material elétrico complementar</b> (disjuntores, DPS, eletrodutos) varia conforme o projeto. A equipe passa a
        lista na visita técnica.
      </p>

      {detailed.map((p) => {
        const k = kindOf(p);
        const rows = partSpecRows(p.kind, p.specs);
        const w = partWarranty(p.kind, p.specs);
        return (
          <div key={p.id} className="rounded-[28px] bg-white p-6 sm:p-9">
            <div className="flex flex-wrap items-center gap-3 border-b border-line-2 pb-4">
              {k && (
                <span className="rounded-full bg-[#14161A] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                  {k.icon} {k.label}
                </span>
              )}
              <h3 className="font-display text-[21px] font-semibold">{p.name}</h3>
              <span className="text-[13px] text-muted">· {kitQty(p.quantity, p.unit)} no kit</span>
            </div>
            <div className={`mt-5 grid gap-6 ${p.image ? "md:grid-cols-[minmax(0,280px)_1fr]" : ""}`}>
              {p.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image} alt={p.name} className="aspect-square w-full rounded-2xl border border-line bg-white object-contain p-3" loading="lazy" />
              )}
              <div className="min-w-0">
                {p.description && <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{p.description}</p>}
                {rows.length > 0 && (
                  <div className="mt-4 rounded-2xl bg-[#14161A] p-5 text-white">
                    <h4 className="font-semibold text-amber">✓ Especificações técnicas</h4>
                    <dl className="mt-2 divide-y divide-white/10 text-[13.5px]">
                      {rows.map((r) => (
                        <div key={r.label} className="flex flex-wrap gap-x-2 py-2">
                          <dt className="font-semibold text-amber">{r.label}:</dt>
                          <dd className="[overflow-wrap:anywhere]">{r.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                {w && <span className="mt-4 inline-flex rounded-full bg-amber px-4 py-2 text-[13px] font-semibold text-[#14161A]">🛡️ {w}</span>}
              </div>
            </div>
          </div>
        );
      })}

      <div className="rounded-[28px] bg-white p-6 sm:p-9">
        <h2 className="text-center font-display text-[24px] font-semibold">Por que comprar com a gente</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {why.map((c) => (
            <div key={c.title} className="rounded-2xl border-t-4 border-amber bg-bg p-5 text-center">
              <span className="text-[28px]" aria-hidden>{c.icon}</span>
              <b className="mt-2 block text-[15px]">{c.title}</b>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{c.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
