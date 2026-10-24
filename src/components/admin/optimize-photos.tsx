"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { publicImageUrl } from "@/lib/products";
import { compressImage, extOf } from "@/lib/image-compress";
import { finishOptimize, listImagesToOptimize, swapImageFile } from "@/app/admin/produtos/optimize-actions";

const mb = (b: number) => `${(b / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

/**
 * Reduz as fotos enviadas antes da otimização automática: baixa cada uma, reduz no navegador
 * (1600 px, WebP), envia o arquivo novo e troca no cadastro. Fotos já leves ficam como estão.
 */
export function OptimizePhotos() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    if (!window.confirm("Otimizar as fotos antigas dos produtos? Pode levar alguns minutos; deixe esta aba aberta.")) return;
    setMsg(null);
    setBusy("Procurando fotos…");
    const res = await listImagesToOptimize();
    if (!res.ok) {
      setBusy(null);
      return setMsg({ ok: false, text: res.error });
    }
    if (!res.images.length) {
      setBusy(null);
      return setMsg({ ok: true, text: "Todas as fotos já estão otimizadas." });
    }

    const supabase = createClient();
    let done = 0, skipped = 0, failed = 0, before = 0, after = 0;
    for (const [i, img] of res.images.entries()) {
      setBusy(`Otimizando ${i + 1} de ${res.images.length}…`);
      try {
        const r = await fetch(publicImageUrl(img.storage_path));
        if (!r.ok) throw new Error("download");
        const blob = await r.blob();
        const original = new File([blob], img.storage_path.split("/").pop() ?? "foto.jpg", { type: blob.type });
        // já leve: não vale perder qualidade recomprimindo
        if (original.size < 300 * 1024) {
          skipped++;
          continue;
        }
        const small = await compressImage(original);
        if (small.size >= original.size * 0.9) {
          skipped++;
          continue;
        }
        const path = `${img.product_id}/${crypto.randomUUID()}.${extOf(small)}`;
        const { error } = await supabase.storage
          .from("products")
          .upload(path, small, { contentType: small.type, cacheControl: "31536000", upsert: false });
        if (error) throw error;
        const sw = await swapImageFile(img.id, path);
        if (!sw.ok) throw new Error(sw.error);
        done++;
        before += original.size;
        after += small.size;
      } catch {
        failed++;
      }
    }

    await finishOptimize();
    router.refresh();
    setBusy(null);
    const parts = [
      done ? `${done} foto${done === 1 ? "" : "s"} otimizada${done === 1 ? "" : "s"} (${mb(before)} → ${mb(after)})` : "Nenhuma foto precisou ser reduzida",
      skipped ? `${skipped} já estava${skipped === 1 ? "" : "m"} leve${skipped === 1 ? "" : "s"}` : "",
      failed ? `${failed} com falha (tente de novo)` : "",
    ].filter(Boolean);
    setMsg({ ok: failed === 0, text: `${parts.join(" · ")}.` });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={run}
        disabled={!!busy}
        className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] font-semibold text-ink-2 transition hover:border-brand disabled:opacity-60"
      >
        {busy ?? "⚡ Otimizar fotos antigas"}
      </button>
      {msg && <span className={`max-w-xs text-right text-xs font-medium ${msg.ok ? "text-green" : "text-red"}`}>{msg.text}</span>}
    </span>
  );
}
