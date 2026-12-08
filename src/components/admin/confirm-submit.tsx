"use client";

import type { ReactNode } from "react";
import { confirmDialog } from "@/components/dialog";

/** Botão de envio que pede confirmação (janela do site) antes de mandar o formulário (07/12/2026). */
export function ConfirmSubmit({ message, children, className = "" }: { message: string; children: ReactNode; className?: string }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={async (e) => {
        const form = e.currentTarget.form;
        e.preventDefault();
        if (form && (await confirmDialog({ title: message, tone: "danger", confirmText: "Confirmar" }))) form.requestSubmit();
      }}
    >
      {children}
    </button>
  );
}
