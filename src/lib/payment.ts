/**
 * Regras de pagamento (Pix e parcelamento).
 * Arquivo puro: usado no servidor e no navegador. Os valores vêm de store_settings + exceções do produto.
 */

export type StoreSettings = {
  pix_discount_pct: number;
  max_installments: number;
  interest_free_installments: number;
  min_installment_cents: number;
  pix_stacks_with_coupon: boolean;
  reserve_minutes: number;
  seller_direct_hours: number;
  release_link_hours: number;
  /** Pix e cartão online ligados em Configurações → Pagamentos (0080). Desligado: some do site e do checkout. */
  online_pix_enabled: boolean;
  online_card_enabled: boolean;
};

export const DEFAULT_SETTINGS: StoreSettings = {
  pix_discount_pct: 5,
  max_installments: 12,
  interest_free_installments: 12,
  min_installment_cents: 5000,
  pix_stacks_with_coupon: true,
  reserve_minutes: 30,
  seller_direct_hours: 24,
  release_link_hours: 48,
  online_pix_enabled: false,
  online_card_enabled: false,
};

/** Colunas de exceção no produto (null = padrão da loja). */
export type ProductPaymentOverrides = {
  pix_discount_pct?: number | null;
  max_installments?: number | null;
  interest_free_installments?: number | null;
};

export const PRODUCT_PAYMENT_COLUMNS = "pix_discount_pct, max_installments, interest_free_installments";

export type PaymentRules = {
  pixPct: number;
  maxInstallments: number;
  interestFree: number;
  minInstallmentCents: number;
};

/**
 * Regras efetivas de um produto: exceção do produto, se houver; senão o padrão da loja.
 * Pix online desligado = sem preço no Pix; cartão online desligado = sem parcelamento (o site não promete
 * o que o checkout não oferece).
 */
export function rulesFor(s: StoreSettings, p?: ProductPaymentOverrides | null): PaymentRules {
  const card = s.online_card_enabled !== false;
  const max = card ? p?.max_installments ?? s.max_installments : 1;
  return {
    pixPct: s.online_pix_enabled !== false ? Number(p?.pix_discount_pct ?? s.pix_discount_pct) : 0,
    maxInstallments: max,
    interestFree: Math.min(p?.interest_free_installments ?? s.interest_free_installments, max),
    minInstallmentCents: s.min_installment_cents,
  };
}

/** Formas de pagamento do site numa frase (rodapé, home, "Como comprar"), conforme Configurações → Pagamentos. */
export function paymentMethodsText(s: StoreSettings): string {
  const r = rulesFor(s);
  const pix = s.online_pix_enabled ? `Pix${r.pixPct > 0 ? " com desconto" : ""}` : null;
  const card = s.online_card_enabled ? `cartão em até ${r.maxInstallments}x` : null;
  const online = [pix, card].filter(Boolean).join(", ");
  if (!online) return "Combinado com o vendedor: maquininha, transferência ou financiamento";
  return `${online.charAt(0).toUpperCase()}${online.slice(1)} ou combinado com o vendedor`;
}

export const pixPrice = (cents: number, pct: number) => Math.round(cents * (1 - pct / 100));

/** Quantas parcelas cabem respeitando a parcela mínima. */
function fitInstallments(cents: number, limit: number, minCents: number) {
  const byMin = minCents > 0 ? Math.floor(cents / minCents) : limit;
  return Math.max(1, Math.min(limit, byMin));
}

/** Melhor oferta sem juros (ex.: 12x de R$ 374,17). null se não dá para parcelar. */
export function interestFreeOffer(cents: number, r: PaymentRules) {
  const n = fitInstallments(cents, r.interestFree, r.minInstallmentCents);
  return n >= 2 ? { n, each: Math.round(cents / n) } : null;
}

/** Máximo de parcelas aceito (com juros acima do "sem juros"). */
export function maxInstallmentsFor(cents: number, r: PaymentRules) {
  return fitInstallments(cents, r.maxInstallments, r.minInstallmentCents);
}

/**
 * Regras de um carrinho/pedido com produtos de regras diferentes:
 * - desconto Pix calculado item a item (cada um com seu %);
 * - parcelas: vale o item mais restritivo.
 */
export function cartPayment(lines: { total: number; rules: PaymentRules }[], fallback: PaymentRules) {
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const pixDiscount = lines.reduce((s, l) => s + Math.round((l.total * l.rules.pixPct) / 100), 0);
  const rules: PaymentRules = lines.length
    ? {
        pixPct: subtotal ? (pixDiscount / subtotal) * 100 : 0,
        maxInstallments: Math.min(...lines.map((l) => l.rules.maxInstallments)),
        interestFree: Math.min(...lines.map((l) => l.rules.interestFree)),
        minInstallmentCents: fallback.minInstallmentCents,
      }
    : fallback;
  return { subtotal, pixDiscount, rules };
}
