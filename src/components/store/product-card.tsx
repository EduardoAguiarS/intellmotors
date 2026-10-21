import Link from "next/link";
import type { ProductCardData } from "@/lib/catalog";
import { brl } from "@/lib/format";

export function ProductCard({ p }: { p: ProductCardData }) {
  return (
    <Link
      href={`/produto/${p.slug}`}
      className="group relative flex flex-col gap-2 rounded-[22px] border border-line bg-white p-3.5 transition duration-300 hover:-translate-y-1 hover:border-transparent hover:shadow-[0_30px_60px_-20px_rgba(15,17,21,.18)]"
    >
      {p.soldOut ? (
        <span className="absolute left-[22px] top-[22px] z-10 rounded-full bg-red/10 px-2.5 py-0.5 text-xs font-semibold text-red">Esgotado</span>
      ) : p.off > 0 ? (
        <span className="absolute left-[22px] top-[22px] z-10 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">{p.off}% OFF</span>
      ) : null}

      <div
        className={`flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#f6f7f9] to-[#eceef2] text-6xl ${p.soldOut ? "opacity-50" : ""}`}
      >
        {p.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.cover} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          "🛴"
        )}
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 text-[12.5px] text-muted">
        <span className="truncate">{[p.brand, p.categoryName].filter(Boolean).join(" · ")}</span>
        {p.freeShipping && <span className="shrink-0 font-semibold text-green">🚚 Frete grátis</span>}
      </div>
      <div className="min-h-[40px] text-[14.5px] font-semibold leading-snug">{p.name}</div>
      <span className="text-[13px] text-muted line-through">{p.oldPrice ? brl(p.oldPrice) : "\u00a0"}</span>
      <div className="font-display text-[21px] font-extrabold tracking-tight">
        {p.multiPrice && <span className="mr-1 font-sans text-xs font-medium text-muted">a partir de</span>}
        {brl(p.price)}
      </div>
      <div className="text-[13px] font-semibold text-green">
        {p.offer ? `${p.offer.n}x de ${brl(p.offer.each)} sem juros` : `ou ${brl(p.pixPrice)} no Pix`}
      </div>
      <span
        className={`mt-1 inline-flex items-center justify-center rounded-full border px-3.5 py-2 text-[13px] font-semibold transition ${
          p.soldOut ? "border-line bg-white text-ink" : "border-brand bg-brand text-white group-hover:bg-brand-600"
        }`}
      >
        {p.soldOut ? "🔔 Avise-me" : "Comprar"}
      </span>
    </Link>
  );
}

export function ProductGrid({ products }: { products: ProductCardData[] }) {
  return (
    <div className="grid gap-[18px] [grid-template-columns:repeat(auto-fill,minmax(215px,1fr))]">
      {products.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}
