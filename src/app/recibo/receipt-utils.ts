import { formatCnpj, storeAddress, type Store } from "@/lib/stores";

/** Impressão: só o papel, sem margens (impressora térmica de 80 mm ou "Salvar como PDF"). */
export const PRINT_CSS = "@media print { .no-print { display: none !important; } html, body { background: #fff !important; } @page { size: 80mm auto; margin: 0; } }";

export function fmtPhone(d: string | null | undefined) {
  const x = (d ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (x.length === 10) return `(${x.slice(0, 2)}) ${x.slice(2, 6)}-${x.slice(6)}`;
  if (x.length === 11) return `(${x.slice(0, 2)}) ${x.slice(2, 7)}-${x.slice(7)}`;
  return d || null;
}

export type ReceiptStore = Store & { legal_name?: string | null; state_reg?: string | null };

/** Cabeçalho do recibo a partir da loja da venda (razão social, CNPJ, IE, endereço, fone). */
export function storeHeader(s: ReceiptStore | null) {
  const cep = s?.cep ? `CEP ${s.cep.replace(/^(\d{5})(\d{3})$/, "$1-$2")}` : null;
  return {
    legalName: s?.legal_name || s?.name || "Intell Solar & Motors",
    cnpj: s?.cnpj ? formatCnpj(s.cnpj) : null,
    ie: s?.state_reg ?? null,
    address: s ? [storeAddress(s), cep].filter(Boolean).join(" · ") : "",
    phone: fmtPhone(s?.phone ?? s?.whatsapp),
  };
}
