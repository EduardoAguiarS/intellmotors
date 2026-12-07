import { describe, expect, it } from "vitest";
import { payLabel, readPayment } from "@/lib/sale-payment";

describe("forma de pagamento (0070)", () => {
  it("à vista não pede parcelas", () => {
    expect(readPayment("pix", "")).toEqual({ paidWith: "pix", installments: 1 });
    expect(payLabel("pix", 1)).toBe("Pix");
  });

  it("parcelado pede de 2 a 48", () => {
    expect(readPayment("cartao_parcelado", "10")).toEqual({ paidWith: "cartao_parcelado", installments: 10 });
    expect(readPayment("cartao_parcelado", "1")).toHaveProperty("error");
    expect(readPayment("financiamento", 60)).toHaveProperty("error");
    expect(payLabel("financiamento", 24)).toBe("Financiamento em 24x");
  });

  it("recusa forma desconhecida", () => {
    expect(readPayment("cheque", "")).toHaveProperty("error");
    expect(payLabel("cheque")).toBeNull();
  });
});
