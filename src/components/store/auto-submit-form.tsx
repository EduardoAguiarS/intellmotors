"use client";
import type { FormHTMLAttributes } from "react";

/** Form GET que se envia sozinho ao marcar checkbox/radio ou trocar um select (filtros do catálogo). */
export function AutoSubmitForm(props: FormHTMLAttributes<HTMLFormElement>) {
  return (
    <form
      {...props}
      onChange={(e) => {
        const t = e.target as HTMLInputElement;
        if (t.type === "checkbox" || t.type === "radio" || t.tagName === "SELECT") e.currentTarget.requestSubmit();
      }}
    />
  );
}
