import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : "localhost";

// páginas legais leem os textos de docs/legal/ (src/lib/legal.ts): a pasta precisa ir junto na publicação
const legalFiles = ["./docs/legal/**/*"];

const nextConfig: NextConfig = {
  // testes de tela no Mac usam outra pasta, para rodar junto com o `npm run dev` (playwright.config.ts)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" },
      { protocol: "http", hostname: "127.0.0.1", pathname: "/storage/v1/object/public/**" },
    ],
  },
  // orçamento solar sem login: a conta de luz (foto reduzida no aparelho ou PDF até 5 MB) vai junto com o formulário
  // segurança S3 (08/12/2026): ninguém abre o site dentro de outro, HTTPS sempre, sem adivinhar tipo de arquivo
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self), payment=(self)" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  outputFileTracingIncludes: {
    "/privacidade": legalFiles,
    "/termos": legalFiles,
    "/trocas-e-devolucoes": legalFiles,
    "/garantia": legalFiles,
  },
};

export default nextConfig;
