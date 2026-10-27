"use client";
import { useEffect, useState } from "react";

/*
 * Convite para instalar o painel como app no celular.
 *
 * - Android (Chrome, Edge, Samsung): o navegador avisa que dá para instalar (evento
 *   beforeinstallprompt); o botão "Instalar" abre a janela de instalação do próprio sistema.
 *   Se o navegador não oferecer, mostramos o caminho pelo menu ⋮.
 * - iPhone/iPad: o iOS não tem botão automático. Mostramos o passo a passo do
 *   "Compartilhar → Adicionar à Tela de Início".
 * - Já aberto como app (tela cheia): nada aparece.
 * - "Agora não": some por 7 dias. Dá para abrir de novo pelo menu "Mais" (evento OPEN_INSTALL_EVENT).
 *
 * Também registra o service worker (public/painel-sw.js), exigido pelo Android para instalar.
 */

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type Os = "ios" | "android" | "other";

const DISMISS_KEY = "painel-instalar-dispensado";
const DISMISS_DAYS = 7;
export const OPEN_INSTALL_EVENT = "painel:instalar";

function detectOs(): Os {
  const ua = navigator.userAgent;
  // iPadOS se apresenta como Mac; o toque denuncia
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/android/i.test(ua)) return "android";
  return "other";
}

export function isStandaloneApp() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

function ShareGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="inline align-[-2px]">
      <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5" />
      <path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" />
    </svg>
  );
}

/** aboveNav: o convite fica acima da barra de menu do celular; na tela de login (sem menu) desce até o rodapé. */
export function InstallApp({ aboveNav = true }: { aboveNav?: boolean }) {
  const [os, setOs] = useState<Os>("other");
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/painel-sw.js", { scope: "/" }).catch(() => {});
    if (isStandaloneApp()) return;

    const current = detectOs();
    setOs(current);
    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
    const quiet = Date.now() - dismissedAt < DISMISS_DAYS * 86_400_000;
    if (current !== "other" && !quiet) setShow(true);

    const onPrompt = (e: Event) => {
      e.preventDefault(); // guarda para o nosso botão
      setPrompt(e as InstallPromptEvent);
      if (!quiet) setShow(true);
    };
    const onInstalled = () => {
      setShow(false);
      setPrompt(null);
    };
    const onOpen = () => {
      setShow(true);
      setSteps(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(OPEN_INSTALL_EVENT, onOpen);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(OPEN_INSTALL_EVENT, onOpen);
    };
  }, []);

  async function install() {
    if (!prompt) return setSteps(true);
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null); // o evento só pode ser usado uma vez
    if (outcome === "accepted") setShow(false);
  }

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(false);
    setSteps(false);
  }

  if (!show) return null;

  return (
    <div
      role="dialog"
      aria-label="Instalar o painel no celular"
      className={`fixed inset-x-3 ${aboveNav ? "bottom-[calc(80px+env(safe-area-inset-bottom))]" : "bottom-[calc(12px+env(safe-area-inset-bottom))]"} z-[60] rounded-[22px] bg-white p-4 shadow-[0_24px_60px_-18px_rgba(20,22,26,.55)] ring-1 ring-black/5 motion-safe:animate-[sheetUp_.3s_cubic-bezier(.2,.8,.2,1)] lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[380px]`}
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pwa/app-icon?size=192" alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl ring-1 ring-black/5" />
        <div className="min-w-0 flex-1">
          <b className="block text-[15px]">Instale o painel no celular</b>
          <span className="block text-[13px] leading-snug text-muted">
            Fica na tela inicial e abre em tela cheia, como um app. Pedidos e avisos na palma da mão.
          </span>
        </div>
        <button type="button" onClick={dismiss} aria-label="Fechar" className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[20px] text-muted hover:bg-bg">
          ×
        </button>
      </div>

      {steps ? (
        <ol className="mt-3 space-y-2 rounded-2xl bg-bg p-3.5 text-[13.5px] leading-snug text-ink-2">
          {os === "ios" ? (
            <>
              <li>
                <b>1.</b> Toque em <b>Compartilhar</b> <ShareGlyph /> — no Safari fica na barra de baixo; no Chrome, no canto de cima.
              </li>
              <li>
                <b>2.</b> Role a lista e toque em <b>Adicionar à Tela de Início</b>.
              </li>
              <li>
                <b>3.</b> Toque em <b>Adicionar</b>. O ícone do painel aparece junto dos seus apps.
              </li>
              <li className="text-xs text-muted">Abriu o link dentro do WhatsApp ou Instagram? Abra no Safari primeiro (menu ⋯ → Abrir no navegador).</li>
            </>
          ) : os === "android" ? (
            <>
              <li>
                <b>1.</b> Toque no menu <b>⋮</b> do navegador (canto de cima).
              </li>
              <li>
                <b>2.</b> Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.
              </li>
              <li>
                <b>3.</b> Confirme. O ícone do painel aparece junto dos seus apps.
              </li>
            </>
          ) : (
            <li>No computador, use o ícone de instalar na barra de endereço do Chrome ou do Edge. No celular, abra este endereço e siga o aviso.</li>
          )}
        </ol>
      ) : (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => void install()}
            className="flex-1 rounded-full bg-blue-600 py-2.5 text-[14px] font-semibold text-white transition hover:bg-blue-700"
          >
            {prompt ? "Instalar" : "Como instalar"}
          </button>
          <button type="button" onClick={dismiss} className="rounded-full px-4 py-2.5 text-[14px] font-medium text-muted hover:bg-bg">
            Agora não
          </button>
        </div>
      )}
    </div>
  );
}
