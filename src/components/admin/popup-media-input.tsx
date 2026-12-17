"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { bannerImageUrl, MAX_IMAGE_BYTES } from "@/lib/products";
import { MAX_ORIGINAL_BYTES, compressImage, extOf } from "@/lib/image-compress";
import { isVideoFile, mbText, uploadErrorText, videoContentType, videoExt } from "@/lib/media";
import { prepareVideo } from "@/lib/video-compress";

/**
 * Mídia da janela de abertura (story/reels): imagem (otimizada, até 1920 px) ou vídeo (até 50 MB),
 * enviada para banners/popup/. Caminho e tipo vão em campos escondidos, salvos com o formulário.
 */
export function PopupMediaInput({ current, currentType }: { current: string | null; currentType: string | null }) {
  const [path, setPath] = useState(current ?? "");
  const [type, setType] = useState<string>(currentType ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function handle(file?: File) {
    setMsg(null);
    if (!file) return;
    const supabase = createClient();

    if (isVideoFile(file)) {
      const prep = await prepareVideo(file, setBusy);
      if (!prep.ok) {
        setBusy(null);
        return setMsg({ ok: false, text: prep.error });
      }
      const video = prep.file;
      setBusy(`Enviando vídeo (${mbText(video.size)})…`);
      // "-o" no nome = já otimizado (a ferramenta de arquivos antigos pula esses)
      const next = `popup/${crypto.randomUUID()}${video !== file ? "-o" : ""}.${videoExt(video)}`;
      const { error } = await supabase.storage
        .from("banners")
        .upload(next, video, { contentType: videoContentType(video), cacheControl: "31536000", upsert: false });
      setBusy(null);
      if (error) return setMsg({ ok: false, text: uploadErrorText(error.message) });
      setPath(next);
      setType("video");
      if (video !== file) {
        return setMsg({
          ok: true,
          text: `Vídeo otimizado de ${mbText(prep.before)} para ${mbText(video.size)}. Clique em “Salvar janela” para publicar.`,
        });
      }
    } else if (file.type.startsWith("image/")) {
      if (file.size > MAX_ORIGINAL_BYTES) return setMsg({ ok: false, text: "A imagem é grande demais (mais de 30 MB)." });
      setBusy("Otimizando e enviando…");
      const small = await compressImage(file, { maxSize: 1920, quality: 0.85 });
      if (small.size > MAX_IMAGE_BYTES) {
        setBusy(null);
        return setMsg({ ok: false, text: "A imagem continua acima de 5 MB mesmo reduzida." });
      }
      const next = `popup/${crypto.randomUUID()}.${extOf(small)}`;
      const { error } = await supabase.storage
        .from("banners")
        .upload(next, small, { contentType: small.type, cacheControl: "31536000", upsert: false });
      setBusy(null);
      if (error) return setMsg({ ok: false, text: `Falha ao enviar: ${error.message}` });
      setPath(next);
      setType("image");
    } else {
      return setMsg({ ok: false, text: "Envie uma imagem (JPG, PNG, WebP) ou um vídeo (MP4, MOV)." });
    }
    setMsg({ ok: true, text: "Arquivo pronto. Clique em “Salvar janela” para publicar." });
  }

  const url = path ? bannerImageUrl(path) : null;

  return (
    <div className="mt-3 flex flex-wrap items-start gap-5">
      <input type="hidden" name="media_path" value={path} />
      <input type="hidden" name="media_type" value={type} />

      {/* prévia em formato de celular */}
      <div className="relative aspect-[9/16] w-[150px] shrink-0 overflow-hidden rounded-[22px] border-[5px] border-[#14161A] bg-[#14161A]">
        {url && type === "video" ? (
          <video src={url} muted autoPlay loop playsInline className="h-full w-full object-cover" />
        ) : url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center px-3 text-center text-[12px] text-white/50">Sem imagem ou vídeo</span>
        )}
      </div>

      <div className="min-w-[200px] flex-1">
        <label
          className={`relative flex min-h-[88px] flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-[#d3d7df] bg-bg px-4 py-4 text-center text-[13px] text-muted transition ${
            busy ? "opacity-60" : "cursor-pointer hover:border-brand hover:bg-brand-50"
          }`}
        >
          <input
            type="file"
            accept="image/*,video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
            disabled={!!busy}
            className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              void handle(f);
            }}
          />
          {busy ? (
            <span className="font-semibold text-ink-2">{busy}</span>
          ) : (
            <span>
              📱 <b className="text-brand-700">{path ? "Trocar" : "Enviar"} imagem ou vídeo</b>
              <span className="mt-1 block text-xs">formato story: 1080 × 1920 (vertical). Imagem e vídeo são otimizados antes de subir.</span>
            </span>
          )}
        </label>
        {path && !busy && (
          <button
            type="button"
            onClick={() => {
              setPath("");
              setType("");
              setMsg({ ok: true, text: "Arquivo removido. Clique em “Salvar janela” para aplicar." });
            }}
            className="-mb-2 inline-block py-2 text-[12.5px] font-medium text-red hover:underline"
          >
            Remover arquivo
          </button>
        )}
        {msg && <p className={`mt-2 text-[13px] font-medium ${msg.ok ? "text-green" : "text-red"}`}>{msg.text}</p>}
      </div>
    </div>
  );
}
