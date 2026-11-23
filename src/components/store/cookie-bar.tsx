"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CONSENT_OPEN_EVENT, readConsent, writeConsent, type CookieConsent } from "@/lib/cookie-consent";

/*
 * Barra de cookies (LGPD · ROADMAP F1): aparece até a pessoa escolher. "Recusar" e "Aceitar" com o mesmo peso.
 * O link "Cookies" do rodapé reabre (CookieSettingsLink).
 */
export function CookieBar() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // 1ª visita: uma janela de cada vez (story → "Onde você está?" → cookies). Só abre depois de ~1,4 s sem nenhuma
    // outra janela aberta, para não aparecer junto com a janela da loja, que também espera o story fechar.
    let timer: ReturnType<typeof setInterval> | undefined;
    if (readConsent() === null) {
      let quiet = 0;
      timer = setInterval(() => {
        quiet = document.querySelector('[role="dialog"]') ? 0 : quiet + 1;
        if (quiet >= 2) {
          clearInterval(timer);
          setOpen(true);
        }
      }, 700);
    }
    const reopen = () => setOpen(true);
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => {
      if (timer) clearInterval(timer);
      window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
    };
  }, []);

  if (!open) return null;

  const choose = (v: CookieConsent) => {
    writeConsent(v);
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-[520px] rounded-2xl border border-line bg-white p-4 text-[13.5px] leading-relaxed text-ink-2 shadow-xl sm:left-4 sm:right-auto sm:mx-0"
    >
      <p>
        Usamos cookies <b className="text-ink">essenciais</b> para o site funcionar (login, sacola e loja escolhida). Com a sua
        permissão, também <b className="text-ink">medimos as visitas</b> para melhorar a loja.{" "}
        <Link href="/privacidade" className="font-semibold text-brand-700 underline">Saiba mais</Link>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => choose("rejected")} className="flex-1 rounded-full border border-line px-4 py-2 font-semibold transition hover:shadow-md">
          Recusar
        </button>
        <button type="button" onClick={() => choose("accepted")} className="flex-1 rounded-full bg-ink px-4 py-2 font-semibold text-white transition hover:bg-black">
          Aceitar
        </button>
      </div>
    </div>
  );
}

/** Link "Cookies" do rodapé: esquece a escolha e reabre a barra. */
export function CookieSettingsLink() {
  return (
    <button
      type="button"
      onClick={() => import("@/lib/cookie-consent").then((m) => m.reopenConsent())}
      className="hover:text-ink hover:underline"
    >
      Cookies
    </button>
  );
}
