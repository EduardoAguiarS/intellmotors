"use client";
import { createContext, useContext, useState, type ReactNode } from "react";

/** Variação escolhida na página do produto, compartilhada entre galeria e área de compra. */
const VariantCtx = createContext<{ selected: string; setSelected: (id: string) => void } | null>(null);

export function VariantProvider({ defaultId, children }: { defaultId: string; children: ReactNode }) {
  const [selected, setSelected] = useState(defaultId);
  return <VariantCtx.Provider value={{ selected, setSelected }}>{children}</VariantCtx.Provider>;
}

export const useSelectedVariant = () => useContext(VariantCtx);
