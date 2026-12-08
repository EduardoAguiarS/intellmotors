"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { MAX_ORIGINAL_BYTES, compressImage } from "@/lib/image-compress";

const MAX = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const size = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1).replace(".", ",")} MB`);

/**
 * Arquivo da conta de luz no painel (07/12/2026). Botão visível (o campo nativo some atrás dele); foto do celular
 * (8–15 MB) é reduzida no navegador antes de enviar, como no formulário do site; PDF acima de 5 MB é recusado aqui,
 * sem perder o que já foi digitado.
 */
const WORD = ["application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

export function BillFileInput({
  name = "bill",
  docs = false,
  label = "Enviar foto ou PDF da conta",
}: { name?: string; docs?: boolean; label?: string }) {
  const types = docs ? [...TYPES, ...WORD] : TYPES;
  const [chosen, setChosen] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const f = input.files?.[0];
    setErro(null);
    setChosen(null);
    if (!f) return;
    const fail = (text: string) => {
      input.value = "";
      setErro(text);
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
    if (!types.includes(out.type)) return fail(docs ? "Use foto (JPG, PNG, WEBP), PDF ou Word." : "Use foto (JPG, PNG ou WEBP) ou PDF.");
    if (out.size > MAX) return fail(`O arquivo tem ${size(out.size)} e o limite é 5 MB. Mande um PDF menor ou uma foto.`);
    if (out !== f) {
      const dt = new DataTransfer();
      dt.items.add(out);
      input.files = dt.files;
    }
    setChosen(`${out.name} · ${size(out.size)}${out !== f ? " (foto reduzida)" : ""}`);
  }

  return (
    <div>
      {/* div (não label): o campo já fica dentro do <label> do Field; preventDefault evita abrir a janela duas vezes */}
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.preventDefault();
          ref.current?.click();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            ref.current?.click();
          }
        }}
        className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-4 py-3 text-[14px] transition hover:border-brand-500 hover:bg-brand-50 ${
          chosen ? "border-brand-500 bg-brand-50" : "border-line"
        } ${busy ? "pointer-events-none opacity-60" : ""}`}
      >
        <span aria-hidden className="text-xl">{chosen ? "✅" : "📎"}</span>
        <span className="min-w-0">
          <b className="block truncate">{busy ? "Reduzindo a foto…" : chosen ?? label}</b>
          <span className="block text-xs text-muted">{chosen ? "Clique para trocar o arquivo" : "Tire a foto na hora (celular) ou escolha um arquivo"}</span>
        </span>
        <input
          ref={ref}
          type="file"
          name={name}
          accept={docs ? "image/jpeg,image/png,image/webp,application/pdf,.doc,.docx" : "image/jpeg,image/png,image/webp,application/pdf"}
          onChange={onChange}
          disabled={busy}
          className="sr-only"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
      {erro && <p className="mt-1 text-xs font-semibold text-red">{erro}</p>}
    </div>
  );
}
