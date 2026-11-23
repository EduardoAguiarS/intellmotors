"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { waLink } from "@/lib/store";
import { SLA_HOURS } from "@/lib/support";
import { ChatIcon } from "./icons";

const BUBBLE_KEY = "im-wa-bubble";
/** sol da logo da Intell (versão redonda, a mesma do ícone do app) */
const SUN = "/pwa/app-icon?size=192";

/**
 * Atendimento flutuante com o NOME DA LOJA escolhida (ROADMAP A1, 22/11): abre um menu com WhatsApp da loja,
 * chamado (com prazo de resposta) e acompanhar pedido. Um balão aparece uma vez por sessão.
 * Some no checkout e no pagamento, onde cobriria o formulário no celular.
 */
export function WhatsAppFloat({
  storeName, whatsapp, hours,
}: {
  /** nome da loja que o site está mostrando (multiloja) */
  storeName: string;
  whatsapp: string;
  hours: string;
}) {
  const pathname = usePathname();
  const [bubble, setBubble] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sessionStorage.getItem(BUBBLE_KEY)) return;
    const t = setTimeout(() => setBubble(true), 6000);
    return () => clearTimeout(t);
  }, []);

  // fecha ao trocar de página, ao clicar fora e com Esc
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const closeBubble = () => {
    setBubble(false);
    sessionStorage.setItem(BUBBLE_KEY, "1");
  };
  const toggle = () => {
    closeBubble();
    setOpen((o) => !o);
  };

  if (pathname.startsWith("/checkout") || pathname.startsWith("/pedido")) return null;

  return (
    <div ref={box} className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 sm:bottom-5 sm:right-5">
      {/* menu de atendimento */}
      {open && (
        <div
          role="dialog"
          aria-label={`Atendimento da ${storeName}`}
          className="w-[min(320px,calc(100vw-2rem))] overflow-hidden rounded-[24px] bg-white shadow-[0_24px_60px_-18px_rgba(20,22,26,.5)] ring-1 ring-black/5 motion-safe:animate-[sheetUp_.25s_cubic-bezier(.2,.8,.2,1)]"
        >
          <div className="flex items-center gap-3 bg-[#14161A] px-4 py-4 text-white">
            <Sun size={46} />
            <div className="min-w-0 flex-1 leading-tight">
              <b className="block text-[15px]">{storeName}</b>
              <span className="text-[13px] text-white/65">Como podemos ajudar?</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[20px] text-white/70 hover:bg-white/10 hover:text-white"
            >
              ×
            </button>
          </div>

          <div className="p-2">
            <Option
              href={waLink(`Olá! Vim pelo site e queria falar com a ${storeName}.`, whatsapp)}
              external
              icon={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#25D366] text-[18px] text-white"><ChatIcon /></span>}
              title="Conversar no WhatsApp"
              text="Resposta rápida no horário da loja"
            />
            <Option
              href="/suporte"
              icon={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-[19px]">🛠️</span>}
              title="Abrir um chamado"
              text={`Manutenção, garantia ou dúvida · resposta em até ${SLA_HOURS} h`}
            />
            <Option
              href="/conta#pedidos"
              icon={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-bg text-[19px]">📦</span>}
              title="Acompanhar meu pedido"
              text="Status, pagamento e entrega"
            />
          </div>
          <p className="border-t border-line-2 px-4 py-2.5 text-center text-[11.5px] text-muted">{hours}</p>
        </div>
      )}

      {/* balão de boas-vindas (uma vez por sessão) */}
      {bubble && !open && (
        <div className="relative max-w-[240px] rounded-2xl rounded-br-md bg-white px-4 py-3 text-[13.5px] text-ink shadow-[0_14px_34px_-14px_rgba(20,22,26,.45)] motion-safe:animate-[heroIn_.35s_ease-out]">
          <button
            type="button"
            onClick={closeBubble}
            aria-label="Fechar"
            className="absolute -left-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[12px] text-white"
          >
            ×
          </button>
          <button type="button" onClick={toggle} className="text-left">
            <b>Ficou com alguma dúvida?</b> Fale com a {storeName} por aqui 👇
          </button>
        </div>
      )}

      {/* botão: sol da logo + nome da loja */}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={`Atendimento da ${storeName}`}
        className="group flex items-center gap-2 transition hover:-translate-y-0.5"
      >
        {/* etiqueta com o texto (só no computador) */}
        <span className="hidden rounded-full bg-white px-4 py-2.5 text-left shadow-[0_10px_26px_-12px_rgba(20,22,26,.45)] ring-1 ring-black/5 sm:block">
          <span className="block text-[11.5px] leading-none text-muted">Dúvidas, suporte ou pedido?</span>
          <b className="mt-1 block text-[14px] leading-none group-hover:text-brand-700">Fale com a {storeName}</b>
        </span>
        <span className="relative flex">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-[0_14px_30px_-10px_rgba(20,22,26,.55)] ring-1 ring-black/5">
            <Sun size={44} />
          </span>
          <span
            className={`absolute bottom-0.5 right-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[13px] text-white ring-2 ring-white transition ${
              open ? "rotate-45 bg-ink" : "bg-brand"
            }`}
          >
            {open ? "+" : <ChatIcon />}
          </span>
        </span>
      </button>
    </div>
  );
}

function Sun({ size }: { size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={SUN} width={size} height={size} alt="" className="shrink-0 rounded-full" />;
}

function Option({
  href, external, icon, title, text,
}: {
  href: string;
  external?: boolean;
  icon: ReactNode;
  title: string;
  text: string;
}) {
  const cls = "flex items-center gap-3 rounded-2xl px-3 py-3 transition hover:bg-bg";
  const body = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <b className="block text-[14.5px] text-ink">{title}</b>
        <span className="block text-[12.5px] leading-snug text-muted">{text}</span>
      </span>
      <span className="text-muted">›</span>
    </>
  );
  return external ? (
    <a href={href} target="_blank" rel="noopener" className={cls}>
      {body}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {body}
    </Link>
  );
}
