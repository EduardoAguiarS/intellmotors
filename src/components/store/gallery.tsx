"use client";
import { useEffect, useMemo, useState } from "react";
import { useSelectedVariant } from "./variant-context";

export type GalleryImage = { src: string; variantId: string | null };

type Item = { kind: "image"; src: string } | { kind: "video"; src: string };

function PlayIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" className={className} aria-hidden>
      <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
    </svg>
  );
}

/**
 * Galeria da página do produto. Com uma variação escolhida, mostra primeiro as fotos dela,
 * depois as fotos gerais ("Todas"). Fotos de outras variações ficam de fora.
 * Se o produto tiver vídeo, ele entra como segundo item (miniatura com ▶).
 */
export function Gallery({ images, name, video = null }: { images: GalleryImage[]; name: string; video?: string | null }) {
  const ctx = useSelectedVariant();
  const selected = ctx?.selected ?? null;
  const [i, setI] = useState(0);

  const items = useMemo<Item[]>(() => {
    const own = images.filter((im) => im.variantId && im.variantId === selected);
    const general = images.filter((im) => !im.variantId);
    const list = own.length || general.length ? [...own, ...general] : images; // nenhuma foto geral nem da variação: mostra todas
    const photos: Item[] = list.map((im) => ({ kind: "image", src: im.src }));
    if (!video) return photos;
    // vídeo logo depois da capa
    return [...photos.slice(0, 1), { kind: "video", src: video }, ...photos.slice(1)];
  }, [images, selected, video]);

  useEffect(() => setI(0), [selected]); // trocou a cor: volta para a primeira foto dela

  if (!items.length) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-[18px] bg-gradient-to-br from-[#f6f7f9] to-[#eceef2] text-[140px]">
        🛴
      </div>
    );
  }

  const current = items[Math.min(i, items.length - 1)];
  const videoIndex = items.findIndex((it) => it.kind === "video");

  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-[18px] bg-gradient-to-br from-[#f6f7f9] to-[#eceef2]">
        {current.kind === "video" ? (
          <video
            key={current.src}
            src={current.src}
            className="h-full w-full bg-[#14161A] object-contain"
            controls
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.src} alt={name} className="h-full w-full object-contain" />
        )}
        {current.kind === "image" && videoIndex >= 0 && (
          <button
            type="button"
            onClick={() => setI(videoIndex)}
            className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#14161A]/85 px-3.5 py-2 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-brand hover:text-[#14161A]"
          >
            <PlayIcon className="text-[14px]" /> Ver vídeo
          </button>
        )}
      </div>
      {items.length > 1 && (
        <div className="mt-2.5 grid grid-cols-5 gap-2.5">
          {items.map((it, k) => (
            <button
              key={`${it.kind}-${it.src}`}
              type="button"
              onClick={() => setI(k)}
              aria-label={it.kind === "video" ? "Vídeo" : `Foto ${k + 1}`}
              className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-bg transition ${k === i ? "border-brand" : "border-transparent hover:border-line"}`}
            >
              {it.kind === "video" ? (
                <>
                  <video src={`${it.src}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full bg-[#14161A] object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-[22px] text-white">
                    <PlayIcon />
                  </span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.src} alt="" className="h-full w-full object-cover" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
