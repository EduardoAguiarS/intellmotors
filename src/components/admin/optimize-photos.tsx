"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { bannerImageUrl, publicImageUrl } from "@/lib/products";
import { compressImage, extOf } from "@/lib/image-compress";
import { canCompressVideo, compressVideo } from "@/lib/video-compress";
import { mbText } from "@/lib/media";
import { setProductVideo } from "@/app/admin/produtos/actions";
import { confirmDialog } from "@/components/dialog";
import {
  finishOptimize,
  listMediaToOptimize,
  swapBannerFile,
  swapImageFile,
  swapPopupVideo,
} from "@/app/admin/produtos/optimize-actions";

const LIGHT_IMAGE = 300 * 1024; // abaixo disso a foto já é leve: não vale recomprimir

async function download(url: string, name: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error("download");
  const blob = await r.blob();
  return new File([blob], name, { type: blob.type });
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * "Otimizar arquivos antigos": reduz o que foi enviado antes da otimização automática
 * (fotos de produtos, banners, vídeos dos produtos e vídeo da janela de abertura).
 * Baixa cada arquivo, reduz no navegador, envia o novo, troca no cadastro e apaga o antigo.
 * O que já está leve fica como está.
 */
export function OptimizePhotos() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    const go = await confirmDialog({
      title: "Otimizar arquivos antigos?",
      message: "Fotos, banners e vídeos enviados antes da otimização automática ficam mais leves, sem mudar nada nos cadastros. Pode levar alguns minutos: use o computador e deixe esta aba aberta até terminar.",
      confirmText: "Otimizar",
      cancelText: "Agora não",
    });
    if (!go) return;
    setMsg(null);
    setBusy("Procurando arquivos…");
    const res = await listMediaToOptimize();
    if (!res.ok) {
      setBusy(null);
      return setMsg({ ok: false, text: res.error });
    }
    const { photos, banners, productVideos, popupVideo } = res.media;
    const videoCount = productVideos.length + (popupVideo ? 1 : 0);
    if (!photos.length && !banners.length && !videoCount) {
      setBusy(null);
      return setMsg({ ok: true, text: "Tudo já está otimizado." });
    }

    const supabase = createClient();
    const done = { photos: 0, banners: 0, videos: 0 };
    let skipped = 0, failed = 0, before = 0, after = 0;
    const videoBlocked = videoCount > 0 && !canCompressVideo();

    /* fotos dos produtos */
    for (const [i, img] of photos.entries()) {
      setBusy(`Fotos ${i + 1} de ${photos.length}…`);
      try {
        const original = await download(publicImageUrl(img.storage_path), img.storage_path.split("/").pop() ?? "foto.jpg");
        if (original.size < LIGHT_IMAGE) { skipped++; continue; }
        const small = await compressImage(original);
        if (small.size >= original.size * 0.9) { skipped++; continue; }
        const path = `${img.product_id}/${crypto.randomUUID()}.${extOf(small)}`;
        const { error } = await supabase.storage.from("products").upload(path, small, { contentType: small.type, cacheControl: "31536000", upsert: false });
        if (error) throw error;
        const sw = await swapImageFile(img.id, path);
        if (!sw.ok) throw new Error(sw.error);
        done.photos++; before += original.size; after += small.size;
      } catch { failed++; }
    }

    /* banners da home */
    for (const [i, b] of banners.entries()) {
      setBusy(`Banners ${i + 1} de ${banners.length}…`);
      try {
        const original = await download(bannerImageUrl(b.image_path), b.image_path);
        if (original.size < LIGHT_IMAGE) { skipped++; continue; }
        const small = await compressImage(original, { maxSize: 2000, quality: 0.85 });
        if (small.size >= original.size * 0.9) { skipped++; continue; }
        const path = `${crypto.randomUUID()}.${extOf(small)}`;
        const { error } = await supabase.storage.from("banners").upload(path, small, { contentType: small.type, cacheControl: "31536000", upsert: false });
        if (error) throw error;
        const sw = await swapBannerFile(b.id, path);
        if (!sw.ok) throw new Error(sw.error);
        done.banners++; before += original.size; after += small.size;
      } catch { failed++; }
    }

    /* vídeos (produtos e janela de abertura) */
    if (!videoBlocked) {
      const videos = [
        ...productVideos.map((v) => ({ kind: "product" as const, productId: v.product_id, path: v.path, bucket: "products" as const })),
        ...(popupVideo ? [{ kind: "popup" as const, productId: null, path: popupVideo, bucket: "banners" as const }] : []),
      ];
      for (const [i, v] of videos.entries()) {
        const label = `Vídeo ${i + 1} de ${videos.length}`;
        setBusy(`${label}: baixando…`);
        try {
          const url = v.bucket === "products" ? publicImageUrl(v.path) : bannerImageUrl(v.path);
          const original = await download(url, v.path.split("/").pop() ?? "video.mp4");
          const small = await compressVideo(original, (p) => setBusy(`${label}: otimizando ${p}%`));
          if (!small) { skipped++; continue; }
          setBusy(`${label}: enviando…`);
          const path = v.kind === "product" ? `${v.productId}/video-${crypto.randomUUID()}-o.mp4` : `popup/${crypto.randomUUID()}-o.mp4`;
          const { error } = await supabase.storage.from(v.bucket).upload(path, small, { contentType: "video/mp4", cacheControl: "31536000", upsert: false });
          if (error) throw error;
          const sw = v.kind === "product" ? await setProductVideo(v.productId!, path) : await swapPopupVideo(path);
          if (!sw.ok) throw new Error(sw.error);
          done.videos++; before += original.size; after += small.size;
        } catch { failed++; }
      }
    }

    await finishOptimize();
    router.refresh();
    setBusy(null);

    const parts: string[] = [];
    const doneList = [
      done.photos ? plural(done.photos, "foto", "fotos") : "",
      done.banners ? plural(done.banners, "banner", "banners") : "",
      done.videos ? plural(done.videos, "vídeo", "vídeos") : "",
    ].filter(Boolean);
    parts.push(doneList.length ? `${doneList.join(", ")} otimizados (${mbText(before)} → ${mbText(after)})` : "Nada precisou ser reduzido");
    if (skipped) parts.push(`${skipped} já estava${skipped === 1 ? "" : "m"} leve${skipped === 1 ? "" : "s"}`);
    if (failed) parts.push(`${failed} com falha (tente de novo)`);
    if (videoBlocked) parts.push("vídeos não otimizados: este navegador não comprime vídeo (use Chrome ou Edge)");
    setMsg({ ok: failed === 0 && !videoBlocked, text: `${parts.join(" · ")}.` });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={run}
        disabled={!!busy}
        className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] font-semibold text-ink-2 transition hover:border-brand disabled:opacity-60"
      >
        {busy ?? "⚡ Otimizar arquivos antigos"}
      </button>
      {msg && <span className={`max-w-xs text-right text-xs font-medium ${msg.ok ? "text-green" : "text-red"}`}>{msg.text}</span>}
    </span>
  );
}
