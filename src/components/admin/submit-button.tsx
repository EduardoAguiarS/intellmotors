"use client";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";
import { confirmDialog, type DialogOptions } from "@/components/dialog";

/**
 * Botão de envio que mostra "Salvando…" e trava enquanto a Server Action roda.
 * `confirm` pede confirmação antes, numa janela do site: aceita só a pergunta
 * ("Excluir este banner?" já vira botão vermelho "Excluir") ou as opções completas.
 */
export function SubmitButton({
  children, className, pendingText = "Salvando…", confirm,
}: { children: ReactNode; className?: string; pendingText?: string; confirm?: string | DialogOptions }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={className}
      onClick={async (e) => {
        if (!confirm) return;
        e.preventDefault();
        const button = e.currentTarget; // guardar antes do await (o React limpa o evento)
        const form = button.form;
        if (await confirmDialog(confirm)) form?.requestSubmit(button);
      }}
    >
      {pending ? pendingText : children}
    </button>
  );
}
