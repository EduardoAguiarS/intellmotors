"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MAX_IMAGE_BYTES, bannerImageUrl } from "@/lib/products";
import { MAX_ORIGINAL_BYTES, compressImage, extOf } from "@/lib/image-compress";

/**
 * Envia a imagem direto do navegador para o bucket `banners` e guarda o caminho
 * num campo escondido (`name`), que vai junto quando o formulário é salvo.
 * Usado para a imagem principal (computador) e para a versão de celular (opcional, removível).
 */
export function BannerImageInput({
  current,
  name = "image_path",
  hint = "1600 × 600 px (a foto é otimizada ao enviar)",
  aspect = "aspect-[8/3]",
  removable = false,
}: {
  current?: string | null;
  name?: string;
  hint?: string;
  /** formato da prévia */
  aspect?: string;
  /** mostra "Remover" (para a imagem opcional de celular) */
  removable?: boolean;
}) {
  const [path, setPath] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handle(file?: File) {
    setErr(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setErr(`"${file.name}" não é uma imagem.`);
    if (file.size > MAX_ORIGINAL_BYTES) return setErr("A imagem é grande demais (mais de 30 MB).");

    setBusy(true);
    // banner ocupa a largura toda: até 2000 px, em WebP
    const small = await compressImage(file, { maxSize: 2000, quality: 0.85 });
    if (small.size > MAX_IMAGE_BYTES) {
      setBusy(false);
      return setErr("A imagem continua acima de 5 MB mesmo reduzida. Tente outra.");
    }
    const next = `${crypto.randomUUID()}.${extOf(small)}`;
    const { error } = await createClient()
      .storage.from("banners")
      .upload(next, small, { contentType: small.type, cacheControl: "31536000", upsert: false });
    setBusy(false);
    if (error) return setErr(`Falha ao enviar: ${error.message}`);
    setPath(next);
  }

  return (
    <div className="mt-3">
      <input type="hidden" name={name} value={path} />
      <label
        className={`group relative block overflow-hidden rounded-2xl border-[1.5px] border-dashed border-[#d3d7df] bg-bg transition ${
          busy ? "opacity-60" : "cursor-pointer hover:border-brand"
        }`}
      >
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          className="absolute inset-0 z-10 cursor-pointer opacity-0 disabled:cursor-not-allowed"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void handle(f);
          }}
        />
        {path ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={bannerImageUrl(path)} alt="" className={`${aspect} w-full object-contain`} />
            <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1.5 text-center text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
              {busy ? "Enviando…" : "Trocar imagem"}
            </span>
          </>
        ) : (
          <span className={`flex ${aspect} flex-col items-center justify-center px-4 text-center text-[13px] text-muted`}>
            {busy ? (
              <b className="text-ink-2">Enviando…</b>
            ) : (
              <>
                <span>
                  🖼️ Arraste aqui ou <b className="text-brand-700">clique para enviar</b>
                </span>
                <span className="mt-1 text-xs">{hint}</span>
              </>
            )}
          </span>
        )}
      </label>
      {removable && path && !busy && (
        <button type="button" onClick={() => setPath("")} className="-mb-2 inline-block py-2 text-[12.5px] font-medium text-red hover:underline">
          Remover
        </button>
      )}
      {err && <p className="mt-2 text-[13px] font-medium text-red">{err}</p>}
    </div>
  );
}
