import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/store";
import { createServiceClient } from "@/lib/supabase/server";

/** Mapa do site para o Google (08/12/2026): páginas públicas e produtos ativos visíveis no site. */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const fixed = ["", "/energia-solar", "/energia-solar/orcamento", "/catalogo", "/lojas", "/como-comprar", "/garantia", "/trocas-e-devolucoes", "/privacidade", "/termos"].map(
    (p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.6 })
  );
  const { data } = await createServiceClient()
    .from("products")
    .select("slug, category:categories(site_visible)")
    .eq("active", true)
    .limit(2000);
  const products = ((data ?? []) as unknown as { slug: string; category: { site_visible: boolean | null } | null }[])
    .filter((p) => p.slug && p.category?.site_visible !== false)
    .map((p) => ({ url: `${base}/produto/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.8 }));
  return [...fixed, ...products];
}
