"use client";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

/** Botão de envio que mostra "Salvando…" e trava enquanto a Server Action roda. `confirm` pede confirmação antes. */
export function SubmitButton({
  children, className, pendingText = "Salvando…", confirm,
}: { children: ReactNode; className?: string; pendingText?: string; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={className}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? pendingText : children}
    </button>
  );
}
