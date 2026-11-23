import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : "localhost";

// páginas legais leem os textos de docs/legal/ (src/lib/legal.ts): a pasta precisa ir junto na publicação
const legalFiles = ["./docs/legal/**/*"];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" },
      { protocol: "http", hostname: "127.0.0.1", pathname: "/storage/v1/object/public/**" },
    ],
  },
  // orçamento solar sem login: a conta de luz (foto reduzida no aparelho ou PDF até 5 MB) vai junto com o formulário
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  outputFileTracingIncludes: {
    "/privacidade": legalFiles,
    "/termos": legalFiles,
    "/trocas-e-devolucoes": legalFiles,
    "/garantia": legalFiles,
  },
};

export default nextConfig;
