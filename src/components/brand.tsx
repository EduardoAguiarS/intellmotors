import Image from "next/image";
import type { CSSProperties } from "react";

/*
 * Marca do site: logo única "INTELL Solar & Motors" (sol laranja + INTELL azul).
 * Um lugar só para trocar logo e tamanhos em todo o site (loja, login, convite, painel, rodapé).
 *
 * Arquivo em public/brand/intellsolar.png (PNG com fundo transparente). Se trocar o arquivo,
 * ajuste aqui o caminho e as medidas (largura × altura em pixels do arquivo).
 */
// 09/12/2026: logo nova (INTELLSOLAR · Energia Solar Fotovoltaica). logo-claro = subtítulo escuro, para fundo claro;
// logo-escuro = subtítulo branco, para fundo escuro (painel). Medidas do arquivo: 2119 × 742.
export const LOGO = { src: "/brand/logo-claro.png", width: 2119, height: 742, alt: "Intellsolar Motors" };
export const LOGO_DARK = { ...LOGO, src: "/brand/logo-escuro.png" };

/** Mesmo `sizes` em todo lugar: o navegador baixa a mesma versão reduzida e reaproveita do cache (o loading abre na hora). */
const LOGO_SIZES = "(max-width: 640px) 200px, 280px";

type Size = "xs" | "sm" | "md" | "lg";

/** Altura da logo (proporção ~2,4 : 1). */
const HEIGHT: Record<Size, string> = {
  xs: "h-9", // topo do painel no celular
  sm: "h-12", // lateral do painel
  md: "h-9 sm:h-11 lg:h-12", // topo da loja e rodapé (o topo cresce junto: h-12 no celular, h-14 a partir do tablet)
  lg: "h-16", // login e convite
};

/**
 * Logo Intellsolar Motors.
 * Funciona em fundo claro e escuro: o azul e o laranja da logo têm bom contraste nos dois.
 */
export function BrandLogo({ size = "md", priority = false, dark = false }: { size?: Size; priority?: boolean; dark?: boolean }) {
  return (
    <Image
      src={dark ? LOGO_DARK.src : LOGO.src}
      width={LOGO.width}
      height={LOGO.height}
      alt={LOGO.alt}
      priority={priority}
      sizes={LOGO_SIZES}
      className={`${HEIGHT[size]} w-auto`}
    />
  );
}

/**
 * Logo "carregando" (telas de loading): preto e branco por baixo, e a versão colorida por cima,
 * revelada de baixo para cima. Quem usa controla quanto aparece da cor pelo `colorStyle`
 * (clip-path) ou por uma animação em `colorClassName`.
 */
export function LogoFill({ colorClassName = "", colorStyle }: { colorClassName?: string; colorStyle?: CSSProperties }) {
  const img = (
    <Image src={LOGO.src} width={LOGO.width} height={LOGO.height} alt="" priority sizes={LOGO_SIZES} className="block h-24 w-auto" />
  );
  return (
    <span aria-hidden className="relative block">
      {/* preto e branco: escurecido para parecer "desligado" */}
      <span className="block opacity-90 grayscale brightness-[.35]">{img}</span>
      {/* colorido: sobe conforme carrega */}
      <span className={`absolute inset-0 ${colorClassName}`} style={colorStyle}>
        {img}
      </span>
    </span>
  );
}
