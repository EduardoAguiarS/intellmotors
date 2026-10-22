import { headers } from "next/headers";
import { siteUrl } from "./store";

/**
 * Endereço de onde o visitante está agora (https://intellmotors.vercel.app, http://localhost:3000,
 * ou o domínio próprio no futuro). Usado nos links de login e nos links enviados a clientes,
 * para não depender da variável NEXT_PUBLIC_SITE_URL estar certa em cada ambiente.
 */
export async function currentOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  if (origin && /^https?:\/\//.test(origin)) return origin.replace(/\/$/, "");
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) {
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return siteUrl();
}
