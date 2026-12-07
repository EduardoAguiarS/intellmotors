import { describe, expect, it } from "vitest";
import { payLabel, readPayment } from "@/lib/sale-payment";

describe("forma de pagamento (0070)", () => {
  it("forma sem parcela fica sempre à vista", () => {
    expect(readPayment("pix", "")).toEqual({ paidWith: "pix", installments: 1 });
    expect(readPayment("pix", "5")).toEqual({ paidWith: "pix", installments: 1 });
    expect(payLabel("pix", 1)).toBe("Pix");
  });

  it("cartão e boleto: à vista por padrão ou de 2x a 48x", () => {
    expect(readPayment("cartao_credito", "")).toEqual({ paidWith: "cartao_credito", installments: 1 });
    expect(payLabel("cartao_credito", 1)).toBe("Cartão de crédito à vista");
    expect(readPayment("cartao_credito", "10")).toEqual({ paidWith: "cartao_credito", installments: 10 });
    expect(payLabel("cartao_credito", 10)).toBe("Cartão de crédito em 10x");
    expect(readPayment("financiamento", 60)).toHaveProperty("error");
    expect(payLabel("financiamento", 24)).toBe("Financiamento em 24x");
  });

  it("recusa forma desconhecida", () => {
    expect(readPayment("cheque", "")).toHaveProperty("error");
    expect(payLabel("cheque")).toBeNull();
  });
});
