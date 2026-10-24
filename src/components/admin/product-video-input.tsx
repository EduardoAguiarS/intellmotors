"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { publicImageUrl } from "@/lib/products";
import { MAX_VIDEO_BYTES, MAX_VIDEO_LABEL, isVideoFile, mbText, uploadErrorText, videoContentType, videoExt } from "@/lib/media";
import { setProductVideo } from "@/app/admin/produtos/actions";

/** Vídeo do produto: envia direto ao Storage (pasta do produto) e registra. Um vídeo por produto. */
export function ProductVideoInput({ productId, current }: { productId: string; current: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function upload(file?: File) {
    setMsg(null);
    if (!file) return;
    if (!isVideoFile(file)) return setMsg({ ok: false, text: "Envie um vídeo MP4, MOV ou WebM." });
    if (file.size > MAX_VIDEO_BYTES)
      return setMsg({ ok: false, text: `O vídeo tem ${mbText(file.size)}; o limite é ${MAX_VIDEO_LABEL}. Encurte ou exporte em 1080p.` });

    setBusy(`Enviando ${mbText(file.size)}… (pode levar um minuto)`);
    const path = `${productId}/video-${crypto.randomUUID()}.${videoExt(file)}`;
    const { error } = await createClient()
      .storage.from("products")
      .upload(path, file, { contentType: videoContentType(file), cacheControl: "31536000", upsert: false });
    if (error) {
      setBusy(null);
      return setMsg({ ok: false, text: uploadErrorText(error.message) });
    }
    setBusy("Salvando…");
    const res = await setProductVideo(productId, path);
    setBusy(null);
    setMsg(res.ok ? { ok: true, text: "Vídeo publicado no produto." } : { ok: false, text: res.error });
    router.refresh();
  }

  async function remove() {
    if (!window.confirm("Remover o vídeo deste produto?")) return;
    setBusy("Removendo…");
    const res = await setProductVideo(productId, null);
    setBusy(null);
    setMsg(res.ok ? { ok: true, text: "Vídeo removido." } : { ok: false, text: res.error });
    router.refresh();
  }

  return (
    <div className="mt-3">
      {current && (
        <div className="mb-3 flex items-start gap-3">
          <video
            src={`${publicImageUrl(current)}#t=0.5`}
            muted
            playsInline
            controls
            preload="metadata"
            className="aspect-[9/16] w-28 rounded-xl bg-[#14161A] object-cover"
          />
          <button type="button" onClick={remove} disabled={!!busy} className="text-[12.5px] font-medium text-red hover:underline">
            Remover vídeo
          </button>
        </div>
      )}
      <label
        className={`relative flex min-h-[72px] flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-[#d3d7df] bg-bg px-4 py-4 text-center text-[13px] text-muted transition ${
          busy ? "opacity-60" : "cursor-pointer hover:border-brand hover:bg-brand-50"
        }`}
      >
        <input
          type="file"
          accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
          disabled={!!busy}
          className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void upload(f);
          }}
        />
        {busy ? (
          <span className="font-semibold text-ink-2">{busy}</span>
        ) : (
          <span>
            🎬 <b className="text-brand-700">{current ? "Trocar vídeo" : "Enviar vídeo"}</b>
            <span className="mt-1 block text-xs">vertical (formato reels), até {MAX_VIDEO_LABEL}</span>
          </span>
        )}
      </label>
      {msg && <p className={`mt-2 text-[13px] font-medium ${msg.ok ? "text-green" : "text-red"}`}>{msg.text}</p>}
    </div>
  );
}
