import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS as PADRAO_DE_FABRICA,
  cartPayment,
  interestFreeOffer,
  maxInstallmentsFor,
  pixPrice,
  rulesFor,
  type PaymentRules,
} from "@/lib/payment";

// Regras de pagamento (src/lib/payment.ts): Pix, parcelas e carrinho com produtos de regras diferentes.
// Com Pix e cartão online ligados (0080); desligados está em formas-de-pagamento.test.ts.
const DEFAULT_SETTINGS = { ...PADRAO_DE_FABRICA, online_pix_enabled: true, online_card_enabled: true };
const padrao = rulesFor(DEFAULT_SETTINGS); // 5% Pix, 12x, 12x sem juros, parcela mínima R$ 50,00

describe("rulesFor: exceção do produto ou padrão da loja", () => {
  it("sem exceção usa o padrão da loja", () => {
    expect(padrao).toEqual({ pixPct: 5, maxInstallments: 12, interestFree: 12, minInstallmentCents: 5000 });
  });

  it("produto com outro desconto no Pix", () => {
    expect(rulesFor(DEFAULT_SETTINGS, { pix_discount_pct: 10 }).pixPct).toBe(10);
  });

  it("null no produto volta para o padrão", () => {
    expect(rulesFor(DEFAULT_SETTINGS, { pix_discount_pct: null, max_installments: null }).pixPct).toBe(5);
  });

  it("'sem juros' nunca passa do máximo de parcelas do produto", () => {
    const r = rulesFor(DEFAULT_SETTINGS, { max_installments: 6 });
    expect(r.maxInstallments).toBe(6);
    expect(r.interestFree).toBe(6);
  });

  it("produto com menos parcelas sem juros que o máximo", () => {
    const r = rulesFor(DEFAULT_SETTINGS, { interest_free_installments: 3 });
    expect(r.maxInstallments).toBe(12);
    expect(r.interestFree).toBe(3);
  });
});

describe("pixPrice: preço no Pix", () => {
  it("5% de R$ 4.490,00 = R$ 4.265,50", () => {
    expect(pixPrice(449000, 5)).toBe(426550);
  });

  it("arredonda para o centavo mais próximo", () => {
    expect(pixPrice(999, 5)).toBe(949); // 9,4905 → 9,49
  });

  it("0% não muda o preço", () => {
    expect(pixPrice(14072, 0)).toBe(14072);
  });
});

describe("parcelas: respeitam a parcela mínima", () => {
  it("R$ 4.490,00 → 12x sem juros de R$ 374,17", () => {
    expect(interestFreeOffer(449000, padrao)).toEqual({ n: 12, each: 37417 });
  });

  it("capacete de R$ 140,72 → 2x de R$ 70,36 (como aparece no site)", () => {
    expect(interestFreeOffer(14072, padrao)).toEqual({ n: 2, each: 7036 });
  });

  it("abaixo de 2 parcelas mínimas não oferece parcelamento", () => {
    expect(interestFreeOffer(9000, padrao)).toBeNull();
    expect(maxInstallmentsFor(9000, padrao)).toBe(1);
  });

  it("sem parcela mínima, vale o limite do produto", () => {
    const semMinimo: PaymentRules = { ...padrao, minInstallmentCents: 0 };
    expect(maxInstallmentsFor(100, semMinimo)).toBe(12);
  });
});

describe("cartPayment: carrinho com produtos de regras diferentes", () => {
  const r10: PaymentRules = { pixPct: 10, maxInstallments: 6, interestFree: 3, minInstallmentCents: 5000 };

  it("Pix item a item e parcelas pelo item mais restritivo", () => {
    const c = cartPayment(
      [
        { total: 10000, rules: padrao },
        { total: 20000, rules: r10 },
      ],
      padrao,
    );
    expect(c.subtotal).toBe(30000);
    expect(c.pixDiscount).toBe(2500); // 5% de 100 + 10% de 200
    expect(c.rules.pixPct).toBeCloseTo(8.333, 2);
    expect(c.rules.maxInstallments).toBe(6);
    expect(c.rules.interestFree).toBe(3);
    expect(c.rules.minInstallmentCents).toBe(5000);
  });

  it("carrinho vazio usa as regras padrão", () => {
    expect(cartPayment([], padrao)).toEqual({ subtotal: 0, pixDiscount: 0, rules: padrao });
  });
});
