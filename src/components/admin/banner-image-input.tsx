"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MAX_IMAGE_BYTES, bannerImageUrl } from "@/lib/products";

/**
 * Envia a imagem direto do navegador para o bucket `banners` e guarda o caminho
 * num campo escondido (image_path), que vai junto quando o formulário é salvo.
 */
export function BannerImageInput({ current }: { current?: string | null }) {
  const [path, setPath] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handle(file?: File) {
    setErr(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setErr(`"${file.name}" não é uma imagem.`);
    if (file.size > MAX_IMAGE_BYTES) return setErr("A imagem passa de 5 MB. Reduza e tente de novo.");

    setBusy(true);
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const next = `${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient()
      .storage.from("banners")
      .upload(next, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    setBusy(false);
    if (error) return setErr(`Falha ao enviar: ${error.message}`);
    setPath(next);
  }

  return (
    <div className="mt-3">
      <input type="hidden" name="image_path" value={path} />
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
            <img src={bannerImageUrl(path)} alt="" className="aspect-[8/3] w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1.5 text-center text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
              {busy ? "Enviando…" : "Trocar imagem"}
            </span>
          </>
        ) : (
          <span className="flex aspect-[8/3] flex-col items-center justify-center px-4 text-center text-[13px] text-muted">
            {busy ? (
              <b className="text-ink-2">Enviando…</b>
            ) : (
              <>
                <span>
                  🖼️ Arraste aqui ou <b className="text-brand-700">clique para enviar</b>
                </span>
                <span className="mt-1 text-xs">1600 × 600 px, até 5 MB</span>
              </>
            )}
          </span>
        )}
      </label>
      {err && <p className="mt-2 text-[13px] font-medium text-red">{err}</p>}
    </div>
  );
}
