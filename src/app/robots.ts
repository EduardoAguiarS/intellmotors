import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/store";

/**
 * robots.txt (08/12/2026): o Google indexa só o site de produção (domínio da loja). Desenvolvimento (localhost e
 * *.vercel.app) fica fora da busca. Painel, conta, sacola, checkout, recibos e comprovantes nunca são indexados.
 */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  if (/localhost|vercel\.app/.test(base)) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api", "/auth", "/conta", "/carrinho", "/checkout", "/entrar", "/pedido", "/recibo", "/comprovante", "/proposta", "/convite", "/aceitar-termos"],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
