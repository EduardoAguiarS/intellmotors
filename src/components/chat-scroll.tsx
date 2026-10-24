"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Área de conversa com rolagem própria (altura máxima), que já abre mostrando as mensagens
 * mais recentes, embaixo, como no WhatsApp. `count` muda quando chega mensagem: rola de novo.
 */
export function ChatScroll({ children, count, className = "" }: { children: ReactNode; count: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);
  return (
    <div
      ref={ref}
      className={`max-h-[min(520px,60vh)] overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin] ${className}`}
    >
      {children}
    </div>
  );
}
