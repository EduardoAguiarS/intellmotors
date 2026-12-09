"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const KEY = "painel-scroll";

/**
 * Salvar sem "pular para o topo" (09/12/2026): ao enviar um formulário, guarda onde a pessoa estava; quando a página
 * volta com o aviso (?ok= / ?erro=), devolve a rolagem para o mesmo ponto. O aviso aparece flutuando (Flash).
 */
function Keeper() {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    const save = () => {
      try {
        sessionStorage.setItem(KEY, JSON.stringify({ path: location.pathname, y: window.scrollY, at: Date.now() }));
      } catch {}
    };
    document.addEventListener("submit", save, true);
    return () => document.removeEventListener("submit", save, true);
  }, []);
  useEffect(() => {
    let saved: { path: string; y: number; at: number } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    } catch {}
    if (!saved || saved.path !== pathname || Date.now() - saved.at > 20000) return;
    sessionStorage.removeItem(KEY);
    if (location.hash) return; // quem voltou para uma âncora (#anexos) fica nela
    const y = saved.y;
    const go = () => window.scrollTo({ top: y });
    requestAnimationFrame(() => requestAnimationFrame(go));
    setTimeout(go, 120);
  }, [pathname, search]);
  return null;
}

export function ScrollKeeper() {
  return (
    <Suspense fallback={null}>
      <Keeper />
    </Suspense>
  );
}
