/*
 * Área do site (ROADMAP A2): "solar" (Energia solar) ou "mobilidade". Só servidor.
 * Endereço /energia-solar… = solar; senão, a escolha guardada no navegador (cookie "area", gravado pela chave do topo);
 * sem escolha = mobilidade (o site de sempre).
 */
import { cache } from "react";
import { cookies, headers } from "next/headers";
import type { SiteArea } from "@/lib/products";
import { getSiteStore } from "@/lib/site-store";

export const AREA_COOKIE = "area";

export const getSiteArea = cache(async (): Promise<SiteArea> => {
  const path = (await headers()).get("x-pathname") ?? "";
  if (path.startsWith("/energia-solar")) return "solar";
  return (await cookies()).get(AREA_COOKIE)?.value === "solar" ? "solar" : "mobilidade";
});

/** WhatsApp da área: na área solar, o WhatsApp de energia solar da loja (0054), se houver. */
export async function areaWhatsapp(fallback: string): Promise<string> {
  if ((await getSiteArea()) !== "solar") return fallback;
  return (await getSiteStore())?.whatsapp_solar || fallback;
}
