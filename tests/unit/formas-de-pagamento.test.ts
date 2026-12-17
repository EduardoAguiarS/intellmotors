import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, interestFreeOffer, paymentMethodsText, rulesFor } from "@/lib/payment";
import { enableProblems, type GatewayStatus } from "@/lib/payment-gateway";

/* Formas de pagamento do site (0080): o que o site promete segue o que está ligado em Configurações → Pagamentos. */

const base = { ...DEFAULT_SETTINGS, pix_discount_pct: 5, max_installments: 12, interest_free_installments: 10 };
const on = (pix: boolean, card: boolean) => ({ ...base, online_pix_enabled: pix, online_card_enabled: card });

describe("regras efetivas", () => {
  it("tudo ligado: Pix e parcelas do cadastro", () => {
    const r = rulesFor(on(true, true));
    expect(r.pixPct).toBe(5);
    expect(r.interestFree).toBe(10);
  });

  it("Pix desligado: sem desconto no Pix", () => {
    expect(rulesFor(on(false, true)).pixPct).toBe(0);
    // exceção do produto também não vale
    expect(rulesFor(on(false, true), { pix_discount_pct: 8 }).pixPct).toBe(0);
  });

  it("cartão desligado: sem parcelamento (nem a exceção do produto)", () => {
    const r = rulesFor(on(true, false), { max_installments: 6 });
    expect(r.maxInstallments).toBe(1);
    expect(interestFreeOffer(500000, r)).toBeNull();
  });
});

describe("frase das formas de pagamento", () => {
  it("cobre as quatro combinações", () => {
    expect(paymentMethodsText(on(true, true))).toBe("Pix com desconto, cartão em até 12x ou combinado com o vendedor");
    expect(paymentMethodsText(on(true, false))).toBe("Pix com desconto ou combinado com o vendedor");
    expect(paymentMethodsText(on(false, true))).toBe("Cartão em até 12x ou combinado com o vendedor");
    expect(paymentMethodsText(on(false, false))).toBe("Combinado com o vendedor: maquininha, transferência ou financiamento");
  });

  it("Pix sem desconto não fala em desconto", () => {
    expect(paymentMethodsText({ ...on(true, false), pix_discount_pct: 0 })).toBe("Pix ou combinado com o vendedor");
  });
});

describe("pode ligar o pagamento online?", () => {
  const ok: GatewayStatus = { gateway: "mercadopago", token: true, webhook: true, reconcile: true, test_mode: false, connection: "ok", account: "LOJA" };

  it("conexão ok e chaves presentes: pode", () => {
    expect(enableProblems(ok, { card: true, publicKey: true })).toEqual([]);
  });

  it("sem chave secreta, chave recusada ou sem aviso automático: não pode", () => {
    expect(enableProblems({ ...ok, token: false, connection: "no_token" }, { card: false, publicKey: true })).toHaveLength(1);
    expect(enableProblems({ ...ok, connection: "invalid_token" }, { card: false, publicKey: true })[0]).toContain("recusada");
    expect(enableProblems({ ...ok, webhook: false }, { card: false, publicKey: true })[0]).toContain("MP_WEBHOOK_SECRET");
  });

  it("cartão exige a chave pública; Pix não", () => {
    expect(enableProblems(ok, { card: true, publicKey: false })[0]).toContain("NEXT_PUBLIC_MP_PUBLIC_KEY");
    expect(enableProblems(ok, { card: false, publicKey: false })).toEqual([]);
  });
});
