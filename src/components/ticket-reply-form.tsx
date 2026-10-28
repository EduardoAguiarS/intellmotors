"use client";
import { useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { compressImage, extOf } from "@/lib/image-compress";
import { MAX_MESSAGE_PHOTOS, MAX_SUPPORT_PHOTO_BYTES, supportPhotoPrefix } from "@/lib/support";
import { SubmitButton } from "@/components/admin/submit-button";

/**
 * Responder na conversa do chamado, com fotos (cliente e equipe usam o mesmo).
 * As fotos são otimizadas no navegador (até 1600 px, WebP) e enviadas na hora para o bucket privado
 * `support`, na pasta de quem envia; os caminhos vão no formulário junto com o texto.
 */
export function TicketReplyForm({
  action, userId, ticketId, placeholder, label, submitText = "Enviar", submitClass, inputClass, footer,
}: {
  action: (fd: FormData) => void | Promise<void>;
  userId: string;
  ticketId: string;
  placeholder: string;
  label?: ReactNode;
  submitText?: string;
  submitClass: string;
  inputClass: string;
  footer?: ReactNode;
}) {
  const [photos, setPhotos] = useState<{ path: string; preview: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function add(files: File[]) {
    setErr(null);
    const room = MAX_MESSAGE_PHOTOS - photos.length;
    const list = files.filter((f) => f.type.startsWith("image/"));
    if (list.length > room) setErr(`Até ${MAX_MESSAGE_PHOTOS} fotos por mensagem.`);
    const sb = createClient();
    for (const [i, f] of list.slice(0, room).entries()) {
      if (f.size > MAX_SUPPORT_PHOTO_BYTES) {
        setErr(`"${f.name}" passa de 20 MB.`);
        continue;
      }
      setBusy(`Otimizando foto ${i + 1}…`);
      const small = await compressImage(f);
      const path = `${supportPhotoPrefix(userId, ticketId)}${crypto.randomUUID()}.${extOf(small)}`;
      setBusy(`Enviando foto ${i + 1}…`);
      const { error } = await sb.storage.from("support").upload(path, small, { contentType: small.type, upsert: false });
      if (error) {
        setErr("Não foi possível enviar uma das fotos. Tente de novo.");
        continue;
      }
      setPhotos((p) => [...p, { path, preview: URL.createObjectURL(small) }]);
    }
    setBusy(null);
  }

  return (
    <form action={action} onSubmit={() => setTimeout(() => setPhotos([]), 0)}>
      {/* fragmento próprio: o título vem pronto da página (servidor) e, solto entre os campos, o React acusava
          "each child in a list should have a unique key" em desenvolvimento. Não muda nada na tela. */}
      {label ? <>{label}</> : null}
      <textarea name="body" rows={3} maxLength={4000} placeholder={placeholder} className={inputClass} />
      {photos.map((p) => (
        <input key={p.path} type="hidden" name="attachments" value={p.path} />
      ))}

      {/* fotos escolhidas */}
      {(photos.length > 0 || busy) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {photos.map((p) => (
            <div key={p.path} className="relative h-16 w-16 overflow-hidden rounded-xl border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((l) => l.filter((x) => x.path !== p.path))}
                aria-label="Tirar foto"
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-[11px] text-white"
              >
                ×
              </button>
            </div>
          ))}
          {busy && <span className="text-xs text-muted">{busy}</span>}
        </div>
      )}
      {err && <p className="mt-2 text-[13px] font-medium text-red">{err}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Enviando…" className={`${submitClass} ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {submitText}
        </SubmitButton>
        {photos.length < MAX_MESSAGE_PHOTOS && (
          <label
            className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line px-4 py-2 text-[13.5px] font-medium text-ink-2 transition hover:border-brand ${
              busy ? "pointer-events-none opacity-60" : ""
            }`}
          >
            <input
              type="file"
              accept="image/*"
              multiple
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={(e) => {
                const f = Array.from(e.target.files ?? []);
                e.target.value = "";
                void add(f);
              }}
            />
            📷 Anexar foto
          </label>
        )}
        <span className="text-xs text-muted">até {MAX_MESSAGE_PHOTOS} fotos · até 20 MB cada</span>
        {footer && <span className="ml-auto">{footer}</span>}
      </div>
    </form>
  );
}
