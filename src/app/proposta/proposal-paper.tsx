import { brl, fmtDate } from "@/lib/format";
import { PROPOSAL_DAYS, type Proposal } from "@/lib/proposal-data";

const num = (n: number, d = 0) => n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-[#f5f5f7] p-4">
      <p className="text-[11px] uppercase tracking-wider text-[#6e6e73]">{label}</p>
      <p className="mt-1 text-[20px] font-bold tracking-tight">{value}</p>
      {sub && <p className="text-[11.5px] text-[#6e6e73]">{sub}</p>}
    </div>
  );
}

/** Proposta comercial em A4 (imprime ou salva em PDF pelo navegador). */
export function ProposalPaper({ p }: { p: Proposal }) {
  const today = new Date();
  const until = new Date(today.getTime() + PROPOSAL_DAYS * 86400000);
  const payback = p.totalCents && p.economyCents ? p.totalCents / (p.economyCents * 12) : null;
  return (
    <article className="mx-auto w-full max-w-[210mm] bg-white p-[12mm] text-[13px] leading-relaxed text-[#1d1d1f] shadow print:max-w-none print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-6 border-b border-[#e5e5ea] pb-5">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element -- impressão: imagem simples */}
          <img src="/brand/intellsolar.png" alt="Intell Solar & Motors" className="h-14 w-auto" />
          <p className="mt-2 text-[11.5px] text-[#6e6e73]">
            {p.store.legalName}
            {p.store.cnpj ? ` · CNPJ ${p.store.cnpj}` : ""}
            <br />
            {p.store.address}
            {p.store.phone ? ` · ${p.store.phone}` : ""}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] uppercase tracking-wider text-[#6e6e73]">Proposta comercial</p>
          <p className="text-[18px] font-bold">{p.code}</p>
          <p className="text-[11.5px] text-[#6e6e73]">
            Emitida em {fmtDate(today.toISOString(), "")}
            <br />
            Válida até {fmtDate(until.toISOString(), "")}
          </p>
        </div>
      </header>

      <h1 className="mt-6 text-[24px] font-bold tracking-tight">
        Sistema de energia solar{p.kwp ? ` de ${num(p.kwp, 2)} kWp` : ""}
      </h1>
      <p className="text-[#6e6e73]">
        Preparado para <b className="text-[#1d1d1f]">{p.client.name}</b>
        {p.client.place ? ` · ${p.client.place}` : ""}
        {p.seller ? ` · atendimento: ${p.seller}` : ""}
      </p>

      <section className="mt-5 grid grid-cols-3 gap-3">
        <Stat label="Produção estimada" value={p.production ? `${num(p.production.kwh)} kWh/mês` : "—"} sub={p.production ? `${num(p.production.kwh * 12)} kWh por ano` : "depende da visita técnica"} />
        <Stat
          label="Economia estimada"
          value={p.economyCents ? `${brl(p.economyCents)}/mês` : "—"}
          sub={p.economyCents ? `${brl(p.economyCents * 12)} por ano` : "informe a conta de luz para calcular"}
        />
        <Stat label="Investimento" value={p.totalCents ? brl(p.totalCents) : "a combinar"} sub={payback ? `retorno em cerca de ${num(payback, 1)} anos` : p.payment ?? undefined} />
      </section>

      {(p.client.kwh || p.client.billCents) && (
        <section className="mt-6">
          <h2 className="text-[14px] font-bold">Seu consumo hoje</h2>
          <p className="mt-1">
            {p.client.kwh ? `${num(p.client.kwh)} kWh por mês` : ""}
            {p.client.kwh && p.client.billCents ? " · " : ""}
            {p.client.billCents ? `conta de ${brl(p.client.billCents)} por mês` : ""}
          </p>
        </section>
      )}

      <section className="mt-6">
        <h2 className="text-[14px] font-bold">O que vem no sistema{p.kitName ? ` · ${p.kitName}` : ""}</h2>
        {p.parts.length === 0 && p.materials.length === 0 ? (
          <p className="mt-1 text-[#6e6e73]">Os equipamentos são definidos na visita técnica.</p>
        ) : (
          <table className="mt-2 w-full border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-[#e5e5ea] text-left text-[11px] uppercase tracking-wider text-[#6e6e73]">
                <th className="py-1.5 pr-3">Qtd.</th>
                <th className="py-1.5 pr-3">Item</th>
                <th className="py-1.5 text-right">Garantia</th>
              </tr>
            </thead>
            <tbody>
              {p.parts.map((x, i) => (
                <tr key={`k${i}`} className="border-b border-[#f0f0f2]">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{x.qty}</td>
                  <td className="py-1.5 pr-3">{x.name}</td>
                  <td className="py-1.5 text-right text-[#6e6e73]">{x.warranty ?? "—"}</td>
                </tr>
              ))}
              {p.materials.map((x, i) => (
                <tr key={`m${i}`} className="border-b border-[#f0f0f2]">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{x.qty} un.</td>
                  <td className="py-1.5 pr-3">{x.name}</td>
                  <td className="py-1.5 text-right text-[#6e6e73]">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="mt-6 grid grid-cols-[1fr_auto] items-start gap-6">
        <div>
          <h2 className="text-[14px] font-bold">Investimento e condições</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>
              Valor total: <b>{p.totalCents ? brl(p.totalCents) : "a combinar"}</b>
              {p.payment ? ` · ${p.payment}` : ""}
            </li>
            <li>Proposta válida por {PROPOSAL_DAYS} dias. Valores e equipamentos confirmados na visita técnica.</li>
            <li>
              A produção é uma média estimada: varia com o clima, a inclinação e a sombra do telhado.
              {p.production ? ` Base: ${p.production.source} (${p.production.place}).` : ""}
            </li>
          </ul>
        </div>
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="h-[26mm] w-[26mm] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: p.qrSvg }} />
          <p className="text-[10px] text-[#6e6e73]">Proposta online</p>
        </div>
      </section>

      <section className="mt-14 grid grid-cols-2 gap-10 text-center text-[12px] text-[#6e6e73]">
        <p className="border-t border-[#1d1d1f] pt-1">{p.client.name}</p>
        <p className="border-t border-[#1d1d1f] pt-1">{p.store.legalName}</p>
      </section>
    </article>
  );
}
