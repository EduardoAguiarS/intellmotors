import { describe, expect, it } from "vitest";
import { parseConsent } from "@/lib/cookie-consent";

// Consentimento de cookies (ROADMAP F1): a escolha é lida do cookie intell_cookies.

describe("parseConsent", () => {
  it("lê aceito e recusado, em qualquer posição", () => {
    expect(parseConsent("intell_cookies=accepted")).toBe("accepted");
    expect(parseConsent("sb=1; intell_cookies=rejected; outro=2")).toBe("rejected");
  });

  it("sem escolha ou valor estranho = ainda não escolheu", () => {
    expect(parseConsent("")).toBeNull();
    expect(parseConsent(null)).toBeNull();
    expect(parseConsent("intell_cookies=talvez")).toBeNull();
    expect(parseConsent("x_intell_cookies=accepted")).toBeNull();
  });
});
