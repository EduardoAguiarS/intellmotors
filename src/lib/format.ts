/** Centavos → "R$ 4.490,00" */
export function brl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Centavos → "4.490,00" (para preencher inputs) */
export function centsToInput(cents: number | null | undefined) {
  if (cents == null) return "";
  return (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Texto digitado pelo admin → centavos.
 * Aceita "4990", "4.990", "4.990,00", "4990,5", "R$ 4.990,00", "4990.00".
 * Retorna null se vazio e NaN se inválido.
 */
export function parseBRL(v: FormDataEntryValue | null): number | null {
  let s = String(v ?? "").replace(/R\$|\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // "4.990" = quatro mil
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

/**
 * Máscara de dinheiro estilo maquininha: só dígitos, preenchendo da direita.
 * "4" → "0,04" · "499000" → "4.990,00" · "" → "".
 */
export function maskMoney(v: string) {
  const d = v.replace(/\D/g, "");
  if (!d) return "";
  return centsToInput(Number(d.slice(-11))); // "0" → "0,00" (frete grátis)
}

/** Inteiro >= 0. Vazio → valor padrão; inválido → NaN. */
export function parseIntField(v: FormDataEntryValue | null, fallback: number) {
  const s = String(v ?? "").trim();
  if (!s) return fallback;
  const n = Number(s);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

/** "Patinete Elétrico Kugoo G2 Pro 800W" → "patinete-eletrico-kugoo-g2-pro-800w" */
export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
