"use client";
import { useEffect, useMemo, useState } from "react";
import { useSelectedVariant } from "./variant-context";

export type GalleryImage = { src: string; variantId: string | null };

/**
 * Galeria da página do produto. Com uma variação escolhida, mostra primeiro as fotos dela,
 * depois as fotos gerais ("Todas"). Fotos de outras variações ficam de fora.
 */
export function Gallery({ images, name }: { images: GalleryImage[]; name: string }) {
  const ctx = useSelectedVariant();
  const selected = ctx?.selected ?? null;
  const [i, setI] = useState(0);

  const shown = useMemo(() => {
    const own = images.filter((im) => im.variantId && im.variantId === selected);
    const general = images.filter((im) => !im.variantId);
    const list = [...own, ...general];
    return list.length ? list : images; // nenhuma foto geral nem da variação: mostra todas
  }, [images, selected]);

  useEffect(() => setI(0), [selected]); // trocou a cor: volta para a primeira foto dela

  if (!shown.length) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-[18px] bg-gradient-to-br from-[#f6f7f9] to-[#eceef2] text-[140px]">
        🛴
      </div>
    );
  }

  const current = shown[Math.min(i, shown.length - 1)];
  return (
    <div>
      <div className="aspect-square overflow-hidden rounded-[18px] bg-gradient-to-br from-[#f6f7f9] to-[#eceef2]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.src} alt={name} className="h-full w-full object-contain" />
      </div>
      {shown.length > 1 && (
        <div className="mt-2.5 grid grid-cols-5 gap-2.5">
          {shown.map((im, k) => (
            <button
              key={im.src}
              type="button"
              onClick={() => setI(k)}
              aria-label={`Foto ${k + 1}`}
              className={`aspect-square overflow-hidden rounded-xl border-2 bg-bg transition ${k === i ? "border-brand" : "border-transparent hover:border-line"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im.src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
