"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { bannerImageUrl } from "@/lib/products";
import { MAX_ORIGINAL_BYTES } from "@/lib/image-compress";
import { OwnerSeal } from "@/components/store/owner-seal";

const OUT = 512; // foto final: 512×512, quadrada

/**
 * Foto do selo: escolhe a imagem, ajusta zoom e posição vendo o selo pronto, e envia já recortada
 * (512 px, WebP) para banners/owner/. O caminho vai num campo escondido e é salvo com o formulário.
 */
export function OwnerPhotoInput({ current, name }: { current: string | null; name: string }) {
  const [path, setPath] = useState(current ?? "");
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offX, setOffX] = useState(0);
  const [offY, setOffY] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  // desenha o recorte atual num quadrado 512×512
  function draw() {
    if (!bmp) return null;
    const c = (canvas.current ??= document.createElement("canvas"));
    c.width = OUT;
    c.height = OUT;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    const side = Math.min(bmp.width, bmp.height) / zoom;
    const cx = bmp.width / 2 + (offX * (bmp.width - side)) / 2;
    const cy = bmp.height / 2 + (offY * (bmp.height - side)) / 2;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, OUT, OUT);
    ctx.drawImage(bmp, cx - side / 2, cy - side / 2, side, side, 0, 0, OUT, OUT);
    return c;
  }

  useEffect(() => {
    const c = draw();
    setPreview(c ? c.toDataURL("image/jpeg", 0.8) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bmp, zoom, offX, offY]);

  async function pick(file?: File) {
    setMsg(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setMsg({ ok: false, text: `"${file.name}" não é uma imagem.` });
    if (file.size > MAX_ORIGINAL_BYTES) return setMsg({ ok: false, text: "A imagem é grande demais (mais de 30 MB)." });
    try {
      const b = await createImageBitmap(file, { imageOrientation: "from-image" });
      setZoom(1);
      setOffX(0);
      setOffY(0);
      setBmp(b);
    } catch {
      setMsg({ ok: false, text: "Não foi possível abrir essa imagem. Tente uma JPG ou PNG." });
    }
  }

  async function confirm() {
    const c = draw();
    if (!c) return;
    setBusy(true);
    const toBlob = (type: string) => new Promise<Blob | null>((ok) => c.toBlob(ok, type, 0.88));
    let blob = await toBlob("image/webp");
    let ext = "webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await toBlob("image/jpeg");
      ext = "jpg";
    }
    if (!blob) {
      setBusy(false);
      return setMsg({ ok: false, text: "Falha ao preparar a foto." });
    }
    const next = `owner/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient()
      .storage.from("banners")
      .upload(next, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: `Falha ao enviar: ${error.message}` });
    setPath(next);
    bmp?.close();
    setBmp(null);
    setMsg({ ok: true, text: "Foto pronta. Clique em “Salvar configurações” para aplicar na loja." });
  }

  const shown = bmp ? preview : path ? bannerImageUrl(path) : null;

  return (
    <div className="mt-4">
      <input type="hidden" name="owner_photo_path" value={path} />
      <div className="flex flex-wrap items-center gap-5">
        <OwnerSeal photo={shown} name={name} size={128} />
        <div className="flex flex-col items-start gap-2">
          <label className="relative cursor-pointer rounded-full border border-line bg-white px-4 py-2 text-[13px] font-semibold text-ink-2 transition hover:border-brand">
            <input
              type="file"
              accept="image/*"
              disabled={busy}
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                void pick(f);
              }}
            />
            {path || bmp ? "Trocar foto" : "Escolher foto"}
          </label>
          {path && !bmp && (
            <button
              type="button"
              onClick={() => {
                setPath("");
                setMsg({ ok: true, text: "Foto removida. Clique em “Salvar configurações” para aplicar." });
              }}
              className="-my-2 inline-block py-2 text-[12.5px] font-medium text-red hover:underline"
            >
              Remover foto
            </button>
          )}
        </div>
      </div>

      {bmp && (
        <div className="mt-4 max-w-md space-y-3 rounded-2xl border border-line-2 bg-bg/60 p-4">
          <Slider label="Aproximar" value={zoom} min={1} max={3} step={0.01} onChange={setZoom} />
          <Slider label="Para os lados" value={offX} min={-1} max={1} step={0.01} onChange={setOffX} />
          <Slider label="Para cima / baixo" value={offY} min={-1} max={1} step={0.01} onChange={setOffY} />
          <p className="text-xs text-muted">Deixe o rosto centralizado no círculo. Moldura ou texto da foto original pode ficar de fora.</p>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={confirm}
              disabled={busy}
              className="rounded-full bg-brand px-4 py-2 text-[13px] font-semibold text-[#14161A] transition hover:bg-[#FFB547] disabled:opacity-60"
            >
              {busy ? "Enviando…" : "Usar esta foto"}
            </button>
            <button
              type="button"
              onClick={() => {
                bmp.close();
                setBmp(null);
              }}
              className="rounded-full px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-white"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {msg && <p className={`mt-2 text-[13px] font-medium ${msg.ok ? "text-green" : "text-red"}`}>{msg.text}</p>}
    </div>
  );
}

function Slider({
  label, value, min, max, step, onChange,
}: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12.5px] font-semibold text-ink-2">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#F7931E]"
      />
    </label>
  );
}
