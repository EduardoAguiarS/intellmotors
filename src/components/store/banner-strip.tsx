import Link from "next/link";
import { bannerImageUrl } from "@/lib/products";
import { ArrowIcon } from "./icons";
import { ScrollRow } from "./scroll-row";

export type BannerData = {
  id: string;
  title: string | null;
  subtitle: string | null;
  image_path: string;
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

function Slide({ b, many, eager }: { b: BannerData; many: boolean; eager: boolean }) {
  const hasText = !!(b.title || b.subtitle);
  const inner = (
    <div className="relative aspect-[16/9] overflow-hidden rounded-[24px] bg-[#14161A] sm:aspect-[8/3]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={bannerImageUrl(b.image_path)}
        alt={b.title ?? ""}
        loading={eager ? "eager" : "lazy"}
        className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
      />
      {hasText && (
        <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/75 via-black/25 to-transparent p-6 text-white sm:justify-center sm:bg-gradient-to-r sm:from-black/70 sm:via-black/30 sm:p-10">
          {b.title && (
            <h2 className="font-display max-w-md text-[clamp(24px,3.6vw,44px)] font-semibold leading-[1.05]">{b.title}</h2>
          )}
          {b.subtitle && <p className="mt-2 max-w-md text-[15px] text-white/80 sm:text-[17px]">{b.subtitle}</p>}
          {b.link && (
            <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-[#1D1D1F] transition group-hover:bg-brand group-hover:text-white">
              Ver mais <ArrowIcon />
            </span>
          )}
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
