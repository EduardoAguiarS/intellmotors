import Link from "next/link";
import { bannerImageUrl } from "@/lib/products";
import { ArrowIcon } from "./icons";
import { ScrollRow } from "./scroll-row";

export type BannerData = {
  id: string;
  title: string | null;
  subtitle: string | null;
  image_path: string;
  /** versão de celular (opcional) */
  mobile_image_path?: string | null;
  link: string | null;
};

/** Faixa de banners da home: um banner ocupa a largura toda; dois ou mais viram carrossel (arrastar ou setas). */
export function BannerStrip({ banners }: { banners: BannerData[] }) {
  if (!banners.length) return null;
  const many = banners.length > 1;
  return (
    <section className="pt-10" aria-label="Promoções">
      {many ? (
        <ScrollRow className="pb-2" label="Promoções">
          {banners.map((b, i) => (
            <Slide key={b.id} b={b} many eager={i === 0} />
          ))}
        </ScrollRow>
      ) : (
        <Slide b={banners[0]} many={false} eager />
      )}
    </section>
  );
}

/*
 * O texto do painel NUNCA vai por cima da arte (as artes já costumam ter texto, e brigava).
 * Com título/subtítulo: legenda numa faixa escura logo abaixo da imagem, com "Ver mais" à direita.
 * Sem texto: só a arte, com um botãozinho "Ver mais" no canto (indica que é clicável).
 */
function Slide({ b, many, eager }: { b: BannerData; many: boolean; eager: boolean }) {
  const hasText = !!(b.title || b.subtitle);
  const more = (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13.5px] font-semibold text-[#1D1D1F] transition group-hover:bg-brand group-hover:text-on-brand">
      Ver mais <ArrowIcon />
    </span>
  );
  const inner = (
    <div className="overflow-hidden rounded-[24px] bg-[#14161A]">
      {/* a imagem define a altura: aparece inteira, no formato enviado */}
      <div className="relative overflow-hidden">
        <picture>
          {b.mobile_image_path && <source media="(max-width: 639px)" srcSet={bannerImageUrl(b.mobile_image_path)} />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={bannerImageUrl(b.image_path)}
            alt={b.title ?? "Promoção"}
            loading={eager ? "eager" : "lazy"}
            className="block h-auto w-full transition duration-700 group-hover:scale-[1.02]"
          />
        </picture>
        {!hasText && b.link && (
          <span className="absolute bottom-3 right-3 shadow-[0_8px_20px_-8px_rgba(0,0,0,.6)] sm:bottom-4 sm:right-4">{more}</span>
        )}
      </div>

      {hasText && (
        <div className="flex items-center gap-4 px-5 py-4 text-white sm:px-7">
          <div className="min-w-0 flex-1">
            {b.title && <h2 className="font-display text-[18px] font-semibold leading-tight sm:text-[21px]">{b.title}</h2>}
            {b.subtitle && <p className="mt-0.5 line-clamp-2 text-[13.5px] text-white/65">{b.subtitle}</p>}
          </div>
          {b.link && more}
        </div>
      )}
    </div>
  );

  const cls = `group block ${many ? "w-[88%] shrink-0 snap-start sm:w-[80%]" : ""}`;
  if (!b.link) return <div className={cls}>{inner}</div>;
  if (/^https?:\/\//.test(b.link)) {
    return (
      <a href={b.link} target="_blank" rel="noopener" className={cls}>
        {inner}
      </a>
    );
  }
  return (
    <Link href={b.link} className={cls}>
      {inner}
    </Link>
  );
}
