"use client";
import { useState } from "react";

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [i, setI] = useState(0);

  if (!images.length) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-[18px] bg-gradient-to-br from-[#f6f7f9] to-[#eceef2] text-[140px]">
        🛴
      </div>
    );
  }

  return (
    <div>
      <div className="aspect-square overflow-hidden rounded-[18px] bg-gradient-to-br from-[#f6f7f9] to-[#eceef2]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={images[i]} alt={name} className="h-full w-full object-contain" />
      </div>
      {images.length > 1 && (
        <div className="mt-2.5 grid grid-cols-5 gap-2.5">
          {images.map((src, k) => (
            <button
              key={src}
              type="button"
              onClick={() => setI(k)}
              aria-label={`Foto ${k + 1}`}
              className={`aspect-square overflow-hidden rounded-xl border-2 bg-bg transition ${k === i ? "border-brand" : "border-transparent hover:border-line"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
