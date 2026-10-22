"use client";
import type { FormHTMLAttributes } from "react";

/** Form GET que se envia sozinho ao marcar checkbox/radio ou trocar um select (filtros do catálogo). */
export function AutoSubmitForm(props: FormHTMLAttributes<HTMLFormElement>) {
  return (
    <form
      {...props}
      onChange={(e) => {
        const t = e.target;
        const toggle = t instanceof HTMLInputElement && (t.type === "checkbox" || t.type === "radio");
        if (toggle || t instanceof HTMLSelectElement) e.currentTarget.requestSubmit();
      }}
    />
  );
}
