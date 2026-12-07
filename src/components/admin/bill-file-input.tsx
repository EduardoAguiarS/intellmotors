"use client";

import { useState, type ChangeEvent } from "react";
import { MAX_ORIGINAL_BYTES, compressImage } from "@/lib/image-compress";

const MAX = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const mb = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1).replace(".", ",")} MB`);

/**
 * Arquivo da conta de luz no painel (07/12/2026). Foto do celular (8–15 MB) é reduzida no navegador antes de enviar,
 * como no formulário do site; PDF acima de 5 MB é recusado aqui, sem perder o que já foi digitado.
 */
export function BillFileInput({ name = "bill" }: { name?: string }) {
  const [msg, setMsg] = useState<{ erro: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const f = input.files?.[0];
    setMsg(null);
    if (!f) return;
    const fail = (text: string) => {
      input.value = "";
      setMsg({ erro: true, text });
    };
    if (f.size > MAX_ORIGINAL_BYTES) return fail("Arquivo grande demais (acima de 30 MB).");
    let out = f;
    if (f.type.startsWith("image/")) {
      setBusy(true);
      try {
        out = await compressImage(f, { maxSize: 2200, quality: 0.85 });
      } finally {
        setBusy(false);
      }
    }
    if (!TYPES.includes(out.type)) return fail("Use foto (JPG, PNG ou WEBP) ou PDF.");
    if (out.size > MAX) return fail(`O arquivo tem ${mb(out.size)} e o limite é 5 MB. Mande um PDF menor ou uma foto.`);
    if (out !== f) {
      const dt = new DataTransfer();
      dt.items.add(out);
      input.files = dt.files;
    }
    setMsg({ erro: false, text: `${out.name} · ${mb(out.size)}${out !== f ? " (foto reduzida)" : ""}` });
  }

  return (
    <div>
      <input
        type="file"
        name={name}
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={onChange}
        disabled={busy}
        className="block w-full text-[14px]"
      />
      {busy && <p className="mt-1 text-xs text-muted">Reduzindo a foto…</p>}
      {msg && <p className={`mt-1 text-xs ${msg.erro ? "font-semibold text-red" : "text-muted"}`}>{msg.text}</p>}
    </div>
  );
}
