"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { publicImageUrl } from "@/lib/products";
import { mbText, uploadErrorText, videoContentType, videoExt } from "@/lib/media";
import { prepareVideo } from "@/lib/video-compress";
import { setProductVideo } from "@/app/admin/produtos/actions";
import { confirmDialog } from "@/components/dialog";

/** Vídeo do produto: otimiza no navegador, envia direto ao Storage (pasta do produto) e registra. Um por produto. */
export function ProductVideoInput({ productId, current }: { productId: string; current: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function upload(file?: File) {
    setMsg(null);
    if (!file) return;
    const prep = await prepareVideo(file, setBusy);
    if (!prep.ok) {
      setBusy(null);
      return setMsg({ ok: false, text: prep.error });
    }
    const video = prep.file;

    setBusy(`Enviando ${mbText(video.size)}…`);
    // "-o" no nome = já otimizado (a ferramenta de arquivos antigos pula esses)
    const path = `${productId}/video-${crypto.randomUUID()}${video !== file ? "-o" : ""}.${videoExt(video)}`;
    const { error } = await createClient()
      .storage.from("products")
      .upload(path, video, { contentType: videoContentType(video), cacheControl: "31536000", upsert: false });
    if (error) {
      setBusy(null);
      return setMsg({ ok: false, text: uploadErrorText(error.message) });
    }
    setBusy("Salvando…");
    const res = await setProductVideo(productId, path);
    setBusy(null);
    const saved = video !== file ? ` Otimizado de ${mbText(prep.before)} para ${mbText(video.size)}.` : "";
    setMsg(res.ok ? { ok: true, text: `Vídeo publicado no produto.${saved}` } : { ok: false, text: res.error });
    router.refresh();
  }

  async function remove() {
    const ok = await confirmDialog({
      title: "Remover o vídeo deste produto?",
      message: "Ele sai da página do produto e é apagado. As fotos continuam.",
      tone: "danger",
      confirmText: "Remover",
      cancelText: "Voltar",
    });
    if (!ok) return;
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
          <button type="button" onClick={remove} disabled={!!busy} className="-my-2 inline-block py-2 text-[12.5px] font-medium text-red hover:underline">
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
            <span className="mt-1 block text-xs">vertical (formato reels). Pode enviar o original do celular: ele é otimizado antes de subir.</span>
          </span>
        )}
      </label>
      {msg && <p className={`mt-2 text-[13px] font-medium ${msg.ok ? "text-green" : "text-red"}`}>{msg.text}</p>}
    </div>
  );
}
