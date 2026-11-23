"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { StoreContact } from "@/lib/site-store";

/**
 * Contato da loja que o site está mostrando, para os componentes do navegador (botões de WhatsApp,
 * horário). Preenchido pelo layout da loja (multiloja, etapa 4b). Fora do layout (ou sem loja), os componentes
 * caem no número reserva de `STORE` (o `waLink` faz isso quando recebe `null`).
 * `multi`: há duas ou mais lojas vendendo pelo site (só aí vale citar o nome da loja nos textos).
 */
export type SiteContactValue = StoreContact & { multi: boolean; /** a pessoa escolheu a loja (ROADMAP A3) */ confirmed: boolean };

const Ctx = createContext<SiteContactValue | null>(null);

export function SiteContactProvider({ value, children }: { value: SiteContactValue; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Contato da loja do site (ou null fora da loja). */
export function useSiteContact() {
  return useContext(Ctx);
}
