"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { waLink } from "@/lib/store";
import { ChatIcon } from "./icons";
import { OwnerSeal } from "./owner-seal";

const BUBBLE_KEY = "im-wa-bubble";

/**
 * "Fale com o Binho": selo dele com o selinho verde do WhatsApp.
 * No computador vem com o texto ao lado; no celular, só o selo.
 * Um balão "Oi! Posso ajudar?" aparece uma vez por sessão, depois de alguns segundos.
 * Some no checkout e no pagamento, onde cobriria o formulário no celular.
 */
export function WhatsAppFloat({ photo, name }: { photo: string | null; name: string }) {
  const pathname = usePathname();
  const [bubble, setBubble] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(BUBBLE_KEY)) return;
    const t = setTimeout(() => setBubble(true), 6000);
    return () => clearTimeout(t);
  }, []);

  const closeBubble = () => {
    setBubble(false);
    sessionStorage.setItem(BUBBLE_KEY, "1");
  };

  if (pathname.startsWith("/checkout") || pathname.startsWith("/pedido")) return null;

  const href = waLink(`Olá, ${name}! Vim pelo site da Intell Motors.`);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 sm:bottom-5 sm:right-5">
      {bubble && (
        <div className="relative max-w-[230px] rounded-2xl rounded-br-md bg-white px-4 py-3 text-[13.5px] text-ink shadow-[0_14px_34px_-14px_rgba(20,22,26,.45)] motion-safe:animate-[heroIn_.35s_ease-out]">
          <button
            type="button"
            onClick={closeBubble}
            aria-label="Fechar"
            className="absolute -left-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[12px] text-white"
          >
            ×
          </button>
          <b>Oi! Eu sou o {name}.</b> Ficou com alguma dúvida? Me chama no WhatsApp 👇
        </div>
      )}

      {/* sem fundo branco atrás do selo: ele fica solto, com a própria sombra dourada */}
      <a
        href={href}
        target="_blank"
        rel="noopener"
        onClick={closeBubble}
        aria-label={`Falar com o ${name} no WhatsApp`}
        className="group flex items-center gap-2 transition hover:-translate-y-0.5"
      >
        {/* etiqueta com o texto (só no computador) */}
        <span className="hidden rounded-full bg-white px-4 py-2.5 shadow-[0_10px_26px_-12px_rgba(20,22,26,.45)] ring-1 ring-black/5 sm:block">
          <span className="block text-[11.5px] leading-none text-muted">Dúvidas? Chama no WhatsApp</span>
          <b className="mt-1 block text-[14px] leading-none group-hover:text-[#1DA851]">Fale com o {name}</b>
        </span>
        {/* sombra "flutuando" desenhada no próprio selo (no iPhone a sombra do CSS saía cortada em retângulo) */}
        <span className="relative flex">
          <OwnerSeal photo={photo} name={name} size={64} detailed={false} shadow="float" />
          <span className="absolute bottom-0.5 right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#25D366] text-[13px] text-white ring-2 ring-white">
            <ChatIcon />
          </span>
        </span>
      </a>
    </div>
  );
}
