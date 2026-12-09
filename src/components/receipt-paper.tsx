/**
 * Recibo de venda no formato da impressora térmica da loja (80 mm), igual ao modelo enviado em 07/12/2026.
 * Não é documento fiscal. Componente sem estado (servidor).
 */
export type ReceiptData = {
  store: { legalName: string; cnpj: string | null; ie: string | null; address: string; phone: string | null };
  items: { code: string; desc: string; qty: number; unitCents: number; totalCents: number }[];
  feeCents: number;
  grossCents: number;
  discountCents: number;
  totalCents: number;
  payment: string | null;
  ref: string;
  seller: string | null;
  customer: { name: string | null; address: string | null; doc: string | null; phone: string | null };
  issuedAt: string;
  note?: string | null;
  /** QR code do comprovante digital (0071). */
  qrSvg?: string;
};

const money = (c: number) => (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Row({ l, r, bold = false }: { l: string; r: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${bold ? "font-bold" : ""}`}>
      <span>{l}</span>
      <span className="text-right">{r}</span>
    </div>
  );
}

const Hr = () => <p className="overflow-hidden whitespace-nowrap">{"-".repeat(60)}</p>;

export function ReceiptPaper({ d }: { d: ReceiptData }) {
  const qty = d.items.reduce((n, i) => n + i.qty, 0);
  return (
    <div className="mx-auto w-[80mm] bg-white px-[4mm] py-[5mm] font-mono text-[12px] leading-[1.4] text-black shadow print:shadow-none">
      {/* eslint-disable-next-line @next/next/no-img-element -- impressão: imagem simples */}
      <img src="/brand/logo-claro.png" alt="Intellsolar Motors" className="mx-auto mb-2 h-[15mm] w-auto" />
      <p className="text-center text-[14px] font-bold">{d.store.legalName}</p>
      {(d.store.cnpj || d.store.ie) && (
        <p className="text-center">{[d.store.cnpj && `CNPJ ${d.store.cnpj}`, d.store.ie && `IE ${d.store.ie}`].filter(Boolean).join("  ")}</p>
      )}
      {d.store.address && <p className="text-center">{d.store.address}</p>}
      {d.store.phone && <p className="text-center">Fone: {d.store.phone}</p>}
      <p className="mt-1 text-center font-bold">COMPROVANTE DE VENDA</p>
      <Row l="Cód Desc" r="Qtd  Vl Uni  Vl Total" bold />
      <Hr />
      {d.items.map((i) => (
        <div key={i.code}>
          <p>
            {i.code}  {i.desc.toUpperCase()}
          </p>
          <p className="text-right">
            {i.qty}  {money(i.unitCents)}  {money(i.totalCents)}
          </p>
        </div>
      ))}
      <Hr />
      <Row l="ITENS/QUANTIDADE" r={`${String(d.items.length).padStart(3, "0")}/${qty}`} />
      <Row l="TAXA ENTREGA R$" r={money(d.feeCents)} />
      <Row l="VALOR TOTAL R$" r={money(d.grossCents)} />
      <Row l="DESCONTO" r={money(d.discountCents)} />
      <Row l="TOTAL LÍQUIDO R$" r={money(d.totalCents)} bold />
      <Row l="Forma de Pagamento" r="Valor Pago" />
      <Row l={d.payment ?? "Não informada"} r={money(d.totalCents)} />
      <p className="mt-1">{d.ref}</p>
      <p className="my-1 text-center font-bold">Não é um documento fiscal</p>
      {d.seller && <p>Vendedor: {d.seller.toUpperCase()}</p>}
      {d.customer.name && <p>Cliente: {d.customer.name.toUpperCase()}</p>}
      {d.customer.address && <p>Endereço: {d.customer.address}</p>}
      {d.customer.doc && <p>CPF/CNPJ: {d.customer.doc}</p>}
      {d.customer.phone && <p>Telefone: {d.customer.phone}</p>}
      {d.note && <p className="mt-1">Obs.: {d.note}</p>}
      <p>Data emissão: {d.issuedAt}</p>
      <p className="mt-10 border-t border-black pt-1 text-center">Assinatura do cliente</p>
      {d.qrSvg && (
        <div className="mt-5 flex flex-col items-center gap-1">
          <div className="h-[30mm] w-[30mm] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: d.qrSvg }} />
          <p className="text-center text-[10px]">Comprovante digital: aponte a câmera do celular</p>
        </div>
      )}
    </div>
  );
}
