"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registerImages } from "@/app/admin/produtos/actions";
import { MAX_IMAGE_BYTES } from "@/lib/products";

/** Envia fotos direto do navegador para o bucket `products` e registra no produto. */
export function PhotoUploader({
  productId, remaining, variants = [],
}: { productId: string; remaining: number; variants?: { id: string; name: string }[] }) {
  const router = useRouter();
  const [variantId, setVariantId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const full = remaining <= 0;

  async function handle(files: File[]) {
    setMsg(null);
    if (!files.length) return;
    if (files.length > remaining) {
      return setMsg({ ok: false, text: `Você pode enviar mais ${remaining} foto${remaining === 1 ? "" : "s"} neste produto.` });
    }
    const bad = files.find((f) => !f.type.startsWith("image/"));
    if (bad) return setMsg({ ok: false, text: `"${bad.name}" não é uma imagem.` });
    const big = files.find((f) => f.size > MAX_IMAGE_BYTES);
    if (big) return setMsg({ ok: false, text: `"${big.name}" passa de 5 MB. Reduza a imagem e tente de novo.` });

    const supabase = createClient();
    const uploaded: string[] = [];
    for (const [i, file] of files.entries()) {
      setBusy(`Enviando ${i + 1} de ${files.length}…`);
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `${productId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage
        .from("products")
        .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
      if (error) {
        setMsg({ ok: false, text: `Falha ao enviar "${file.name}": ${error.message}` });
        break;
      }
      uploaded.push(path);
    }

    if (uploaded.length) {
      setBusy("Salvando…");
      const res = await registerImages(productId, uploaded, variantId || null);
      if (res.ok) setMsg({ ok: true, text: res.count === 1 ? "Foto enviada." : `${res.count} fotos enviadas.` });
      else setMsg({ ok: false, text: res.error });
      router.refresh();
    }
    setBusy(null);
  }

  return (
    <div className="mt-3">
      {variants.length > 1 && (
        <label className="mb-2 flex items-center gap-2 text-[13px] text-ink-2">
          <span className="shrink-0 font-semibold">Estas fotos são de:</span>
          <select
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
            className="w-full rounded-lg border border-line bg-white px-2 py-1.5 text-[13px] outline-none focus:border-brand"
          >
            <option value="">Todas as variações</option>
            {variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
      )}
      <label
        className={`relative flex min-h-[96px] flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-[#d3d7df] bg-bg px-4 py-5 text-center text-[13px] text-muted transition ${
          full || busy ? "opacity-60" : "cursor-pointer hover:border-brand hover:bg-brand-50"
        }`}
      >
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={full || !!busy}
          className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            void handle(files);
          }}
        />
        {busy ? (
          <span className="font-semibold text-ink-2">{busy}</span>
        ) : full ? (
          <span>Limite de 8 fotos atingido. Remova uma para enviar outra.</span>
        ) : (
          <span>
            🖼️ Arraste aqui ou <b className="text-brand-700">clique para enviar</b>
            <span className="mt-1 block text-xs">pode escolher várias de uma vez</span>
          </span>
        )}
      </label>
      {msg && <p className={`mt-2 text-[13px] font-medium ${msg.ok ? "text-green" : "text-red"}`}>{msg.text}</p>}
    </div>
  );
}
