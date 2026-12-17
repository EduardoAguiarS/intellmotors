import Link from "next/link";
import { metersOf, specScaleOf, type ProductCardData, type SpecScale } from "@/lib/catalog";
import { brl } from "@/lib/format";
import { isLight } from "@/lib/colors";
import { SpecMeter } from "./spec-meter";
import { ArrowIcon } from "./icons";
import { ScrollRow } from "./scroll-row";
import { BinhoPickBadge } from "./binho";

export function ColorDots({ colors, size = 10 }: { colors: { name: string; hex: string }[]; size?: number }) {
  if (colors.length < 2) return null;
  return (
    <div className="flex items-center gap-1.5" aria-label={`Cores: ${colors.map((c) => c.name).join(", ")}`}>
      {colors.slice(0, 6).map((c) => (
        <span
          key={c.hex}
          title={c.name}
          style={{ width: size, height: size, background: c.hex }}
          className={`rounded-full ring-2 ring-white ${isLight(c.hex) ? "outline outline-1 outline-black/15" : ""}`}
        />
      ))}
    </div>
  );
}

/**
 * Card de produto: foto num "palco" cinza, marca, nome, dois medidores (potência e autonomia)
 * em escala com o catálogo, preço e botão. Altura total (h-full) para a fileira ficar alinhada.
 */
export function ProductCard({ p, scale }: { p: ProductCardData; scale: SpecScale }) {
  const meters = metersOf(p.specs, scale, p.area === "solar" ? ["potencia_kwp", "geracao_kwh_mes"] : ["potencia_w", "autonomia_km"]);
  const badge = p.soldOut ? "Esgotado" : p.off > 0 ? `−${p.off}%` : p.freeShipping ? "Frete grátis" : null;
  return (
    <Link
      href={`/produto/${p.slug}`}
      className="group flex h-full w-full flex-col rounded-[24px] bg-white p-2 transition duration-300 hover:-translate-y-1 hover:shadow-[0_22px_44px_-26px_rgba(20,22,26,.45)]"
    >
      <div className={`relative flex aspect-[5/4] items-center justify-center overflow-hidden rounded-[18px] bg-[#EEF0F3] ${p.soldOut ? "opacity-60" : ""}`}>
        {badge && (
          <span
            className={`absolute left-3 top-3 z-10 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
              p.soldOut ? "bg-white text-muted" : "bg-ink text-white"
            }`}
          >
            {badge}
          </span>
        )}
        {p.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.cover}
            alt={p.name}
            loading="lazy"
            className="blend-photo max-h-[84%] max-w-[86%] object-contain transition duration-500 group-hover:scale-[1.05]"
          />
        ) : (
          <span className="text-5xl text-[#D5D8DE]">⚡</span>
        )}
        {p.binhoPick && (
          <div className="absolute bottom-2.5 left-2.5 z-10">
            <BinhoPickBadge />
          </div>
        )}
        <div className="absolute bottom-3 right-3">
          <ColorDots colors={p.colors} />
        </div>
      </div>

      <div className="flex flex-1 flex-col px-4 pb-4 pt-4">
        <p className="text-[12.5px] text-muted">{p.brand ?? p.categoryName ?? "\u00a0"}</p>
        <h3 className="font-display mt-0.5 line-clamp-2 min-h-[2.4em] text-[18px] font-semibold leading-[1.2]">{p.name}</h3>

        {meters.length > 0 && (
          <div className="mt-4 space-y-2.5">
            {meters.map((m) => <SpecMeter key={m.key} m={m} size="sm" />)}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <div className="min-w-0">
            {p.oldPrice && <span className="block text-[12.5px] text-muted line-through">{brl(p.oldPrice)}</span>}
            {/* preço 0 = "a definir" (0078): só acontece em kit só orçamento, que fica no site sem valor */}
            <span className="font-display block text-[20px] font-semibold leading-tight">
              {p.price > 0 ? (
                <>
                  {(p.multiPrice || p.quoteOnly) && <span className="mr-1 font-sans text-[12px] font-normal text-muted">a partir de</span>}
                  {brl(p.price)}
                </>
              ) : (
                "Sob consulta"
              )}
            </span>
            <span className="block text-[12.5px] text-muted">
              {p.quoteOnly
                ? "Orçamento pelo WhatsApp"
                : p.offer
                  ? `${p.offer.n}x de ${brl(p.offer.each)} sem juros`
                  : p.pixPrice < p.price
                    ? `${brl(p.pixPrice)} no Pix`
                    : "\u00a0" /* sem Pix nem parcelamento online (0080): linha vazia mantém a altura do cartão */}
            </span>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-[18px] text-white transition group-hover:bg-brand">
            <ArrowIcon />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function ProductGrid({ products, scale }: { products: ProductCardData[]; scale?: SpecScale }) {
  const s = scale ?? specScaleOf(products);
  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
      {products.map((p) => (
        <ProductCard key={p.id} p={p} scale={s} />
      ))}
    </div>
  );
}

/**
 * Fileira que rola para o lado (arrastar no celular, setas no computador).
 * Os cards esticam até a altura do maior (alinhados). As setas ficam no meio da altura dos cards
 * (desconta os 24px de respiro embaixo, o pb-6, que existe só para a sombra).
 */
export function ProductShelf({ products, scale, label = "Produtos" }: { products: ProductCardData[]; scale?: SpecScale; label?: string }) {
  const s = scale ?? specScaleOf(products);
  return (
    <ScrollRow className="items-stretch pb-6" arrowTop="top-[calc(50%-12px)] -translate-y-1/2" label={label}>
      {products.map((p) => (
        <div key={p.id} className="flex w-[280px] shrink-0 snap-start sm:w-[300px]">
          <ProductCard p={p} scale={s} />
        </div>
      ))}
    </ScrollRow>
  );
}
