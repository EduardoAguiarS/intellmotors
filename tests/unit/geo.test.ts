import { describe, expect, it } from "vitest";
import { distanceKm, nearest, parseLatLng } from "@/lib/geo";

// Posição das lojas e "Usar minha localização" (ROADMAP A3b)

const venceslau = { name: "Venceslau", lat: -21.8732, lng: -51.8439 };
const bataguassu = { name: "Bataguassu", lat: -21.7139, lng: -52.4217 };

describe("parseLatLng", () => {
  it("aceita o formato copiado do Google Maps", () => {
    expect(parseLatLng("-21.87324, -51.84391")).toEqual({ lat: -21.87324, lng: -51.84391 });
  });
  it("aceita espaço ou ponto e vírgula entre os números", () => {
    expect(parseLatLng("-21.8 -51.8")).toEqual({ lat: -21.8, lng: -51.8 });
    expect(parseLatLng(" -21.8;-51.8 ")).toEqual({ lat: -21.8, lng: -51.8 });
  });
  it("vazio = sem posição (o campo é opcional)", () => {
    expect(parseLatLng("")).toBeNull();
    expect(parseLatLng(undefined)).toBeNull();
  });
  it("recusa texto, um número só e pontos fora do Brasil", () => {
    expect(parseLatLng("Av. Tiradentes, 646")).toBe("invalid");
    expect(parseLatLng("-21.87")).toBe("invalid");
    expect(parseLatLng("48.8584, 2.2945")).toBe("invalid"); // Paris
    expect(parseLatLng("-51.84, -21.87")).toBe("invalid"); // números trocados
  });
});

describe("distância e loja mais perto", () => {
  it("Venceslau → Bataguassu fica em torno de 60 km em linha reta", () => {
    const km = distanceKm(venceslau, bataguassu);
    expect(km).toBeGreaterThan(55);
    expect(km).toBeLessThan(65);
  });
  it("quem está em Venceslau fica com a loja de Venceslau", () => {
    expect(nearest([bataguassu, venceslau], { lat: -21.87, lng: -51.84 })?.item.name).toBe("Venceslau");
  });
  it("quem está em Bataguassu fica com a loja de Bataguassu", () => {
    expect(nearest([venceslau, bataguassu], { lat: -21.71, lng: -52.42 })?.item.name).toBe("Bataguassu");
  });
  it("sem lojas com posição = nenhuma sugestão", () => {
    expect(nearest([], { lat: -21.87, lng: -51.84 })).toBeNull();
  });
});
