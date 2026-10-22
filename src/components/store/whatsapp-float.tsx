"use client";
import { usePathname } from "next/navigation";
import { waLink } from "@/lib/store";
import { ChatIcon } from "./icons";

/** Botão flutuante do WhatsApp. Some no checkout e no pagamento, onde cobriria o formulário no celular. */
export function WhatsAppFloat() {
  const pathname = usePathname();
  if (pathname.startsWith("/checkout") || pathname.startsWith("/pedido")) return null;
  return (
    <a
      href={waLink("Olá! Vim pelo site da Intell Motors.")}
      target="_blank"
      rel="noopener"
      aria-label="Falar com a loja no WhatsApp"
      title="Falar com a loja no WhatsApp"
      className="fixed bottom-5 right-5 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-[24px] text-white shadow-[0_10px_24px_-8px_rgba(0,0,0,.35)] transition hover:scale-105"
    >
      <ChatIcon />
    </a>
  );
}
