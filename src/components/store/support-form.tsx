"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { compressImage, extOf } from "@/lib/image-compress";
import { maskPhone } from "@/lib/validators";
import { waLink } from "@/lib/store";
import { MAX_SUPPORT_PHOTO_BYTES, MAX_TICKET_PHOTOS, SLA_HOURS, TICKET_TYPE, friendlyDeadline, type TicketType } from "@/lib/support";
import { createTicket } from "@/app/(loja)/suporte/actions";
import { useSiteContact } from "./site-contact";

type OrderOpt = { id: string; label: string };

const inputCls =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15";
const lbl = "mb-1.5 mt-5 block text-[14px] font-semibold";

export function SupportForm({
  userId, orders, defaults, defaultType, defaultOrder,
}: {
  userId: string | null;
  orders: OrderOpt[];
  defaults: { name: string; whatsapp: string; email: string };
  defaultType?: string;
  defaultOrder?: string;
}) {
  const [type, setType] = useState<TicketType | "">((defaultType as TicketType) ?? "");
  const [orderId, setOrderId] = useState(defaultOrder ?? "");
  const [description, setDescription] = useState("");
  const [name, setName] = useState(defaults.name);
  const [whatsapp, setWhatsapp] = useState(maskPhone(defaults.whatsapp));
  const [email, setEmail] = useState(defaults.email);
  const [website, setWebsite] = useState("");
  const [photos, setPhotos] = useState<{ path: string; preview: string }[]>([]);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const contact = useSiteContact(); // WhatsApp da loja que o site está mostrando (multiloja)

  async function addPhotos(files: File[]) {
    setError(null);
    if (!userId) return;
    const room = MAX_TICKET_PHOTOS - photos.length;
    const list = files.filter((f) => f.type.startsWith("image/")).slice(0, room);
    if (!list.length) return;
    const sb = createClient();
    for (const [i, f] of list.entries()) {
      if (f.size > MAX_SUPPORT_PHOTO_BYTES) {
        setError(`"${f.name}" passa de 20 MB.`);
        continue;
      }
      setUploading(`Enviando foto ${i + 1} de ${list.length}…`);
      const small = await compressImage(f);
      const path = `${userId}/${crypto.randomUUID()}.${extOf(small)}`;
      const { error: upErr } = await sb.storage.from("support").upload(path, small, { contentType: small.type, upsert: false });
      if (upErr) {
        setError("Não foi possível enviar uma das fotos. Tente de novo.");
        continue;
      }
      setPhotos((p) => [...p, { path, preview: URL.createObjectURL(small) }]);
    }
    setUploading(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!type) return setError("Escolha o assunto do chamado.");
    start(async () => {
      const r = await createTicket({
        type,
        orderId: orderId || null,
        description,
        name,
        whatsapp,
        email,
        attachments: photos.map((p) => p.path),
        website,
      });
      if (r.ok) {
        setDone(r.number);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else setError(r.error);
    });
  }

  if (done !== null) {
    return (
      <div className="rounded-[28px] bg-white p-8 text-center sm:p-12">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-green/10 text-[32px]">✓</div>
        <h2 className="font-display mt-5 text-[28px] font-semibold">Chamado #{done} aberto</h2>
        <p className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full bg-green/10 px-4 py-2 text-[15px] font-semibold text-[#0f5132]">
          ⏱ Respondemos até {friendlyDeadline(new Date(Date.now() + SLA_HOURS * 3600_000))}
        </p>
        <p className="mx-auto mt-3 max-w-md text-[15px] text-muted">
          A resposta fica neste chamado{userId ? " (em Minha conta → Suporte e garantia)" : ""} e avisamos você pelo WhatsApp {whatsapp}.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <a
            href={waLink(`Olá! Abri o chamado #${done} no site e queria agilizar o atendimento.`, contact?.whatsapp)}
            target="_blank"
            rel="noopener"
            className="rounded-full bg-[#25D366] px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-[#1DA851]"
          >
            Quer agilizar? Chame no WhatsApp
          </a>
          <Link href="/" className="rounded-full px-6 py-3 text-[15px] font-medium ring-1 ring-line transition hover:bg-white">
            Voltar para a loja
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-[28px] bg-white p-6 sm:p-9">
      {/* assunto */}
      <span className="block text-[14px] font-semibold">Qual é o assunto?</span>
      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
        {(Object.keys(TICKET_TYPE) as TicketType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`flex items-start gap-3 rounded-2xl border-[1.5px] p-4 text-left transition ${
              type === t ? "border-brand bg-brand-50" : "border-line hover:border-[#c7c7cc]"
            }`}
          >
            <span className="text-[24px] leading-none">{TICKET_TYPE[t].icon}</span>
            <span>
              <b className={`block text-[15px] ${type === t ? "text-brand-700" : ""}`}>{TICKET_TYPE[t].label}</b>
              <span className="text-[13px] text-muted">{TICKET_TYPE[t].hint}</span>
            </span>
          </button>
        ))}
      </div>

      {/* pedido */}
      {userId && orders.length > 0 && (
        <label className="block">
          <span className={lbl}>É sobre algum pedido? <span className="font-normal text-muted">(opcional)</span></span>
          <select value={orderId} onChange={(e) => setOrderId(e.target.value)} className={inputCls}>
            <option value="">Não é sobre um pedido específico</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </label>
      )}

      {/* descrição */}
      <label className="block">
        <span className={lbl}>O que aconteceu?</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={5}
          maxLength={3000}
          required
          placeholder="Ex.: Meu patinete começou a fazer um barulho na roda traseira quando passo de 15 km/h."
          className={inputCls}
        />
      </label>

      {/* fotos */}
      <span className={lbl}>
        Fotos <span className="font-normal text-muted">(opcional, até {MAX_TICKET_PHOTOS} de até 20 MB, ajudam muito no diagnóstico)</span>
      </span>
      {userId ? (
        <div className="flex flex-wrap gap-2.5">
          {photos.map((p) => (
            <div key={p.path} className="relative h-20 w-20 overflow-hidden rounded-xl border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((list) => list.filter((x) => x.path !== p.path))}
                aria-label="Tirar foto"
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-[13px] text-white"
              >
                ×
              </button>
            </div>
          ))}
          {photos.length < MAX_TICKET_PHOTOS && (
            <label
              className={`relative flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed border-[#d3d7df] text-center text-[11px] text-muted transition hover:border-brand ${
                uploading ? "opacity-60" : ""
              }`}
            >
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={!!uploading}
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={(e) => {
                  const f = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  void addPhotos(f);
                }}
              />
              <span className="text-[22px]">📷</span>
              {uploading ? "Enviando…" : "Adicionar"}
            </label>
          )}
          {uploading && <p className="w-full text-xs text-muted">{uploading}</p>}
        </div>
      ) : (
        <p className="rounded-xl bg-bg px-4 py-3 text-[13px] text-muted">
          <Link href="/entrar?next=/suporte" className="font-semibold text-brand-700 underline">Entre na sua conta</Link> para anexar fotos e
          escolher o pedido. Ou envie sem fotos preenchendo seus dados abaixo.
        </p>
      )}

      {/* contato */}
      <div className="mt-2 grid gap-x-4 sm:grid-cols-2">
        <label className="block">
          <span className={lbl}>Seu nome</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" className={inputCls} />
        </label>
        <label className="block">
          <span className={lbl}>WhatsApp para resposta</span>
          <input
            value={whatsapp}
            onChange={(e) => setWhatsapp(maskPhone(e.target.value))}
            required
            inputMode="tel"
            autoComplete="tel"
            placeholder="(18) 99999-0000"
            className={inputCls}
          />
        </label>
        {!userId && (
          <label className="block sm:col-span-2">
            <span className={lbl}>E-mail <span className="font-normal text-muted">(opcional)</span></span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" className={inputCls} />
          </label>
        )}
      </div>
      {/* isca para robôs: invisível para pessoas */}
      <input
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
      />

      {error && <p className="mt-4 rounded-xl bg-red/10 px-4 py-3 text-[14px] font-medium text-[#7a1f23]">{error}</p>}

      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          disabled={pending || !!uploading}
          className="w-full rounded-full bg-brand py-3.5 text-[15px] font-semibold text-on-brand transition hover:brightness-110 disabled:opacity-60 sm:w-auto sm:px-10"
        >
          {pending ? "Enviando…" : "Abrir chamado"}
        </button>
        <span className="text-[13.5px] font-medium text-[#0f5132]">⏱ Resposta em até {SLA_HOURS} horas</span>
      </div>
    </form>
  );
}
