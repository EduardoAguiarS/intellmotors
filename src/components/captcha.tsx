"use client";
import { useEffect, useRef, useState } from "react";
import { CAPTCHA_FIELD, captchaSiteKey } from "@/lib/captcha";

/*
 * Caixa "Não sou um robô" (Cloudflare Turnstile). Quase sempre se resolve sozinha em 1 ou 2 segundos; às vezes pede
 * um clique. Põe a prova num campo escondido `captcha` dentro do formulário (para Server Actions e formulários comuns)
 * e avisa por onToken (para formulários controlados, como o cadastro). Regras do servidor em src/lib/captcha.ts.
 *
 * Sem NEXT_PUBLIC_TURNSTILE_SITE_KEY não mostra nada. A prova vale uma vez só: o componente pede outra sozinho a cada
 * envio do formulário em que está (precisa estar DENTRO do <form>).
 */

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null; // deixa tentar de novo na próxima vez
      s.remove();
      reject(new Error("turnstile"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export function Captcha({ onToken, className = "" }: { onToken?: (token: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const notify = useRef(onToken);
  useEffect(() => {
    notify.current = onToken;
  }, [onToken]);
  const [token, setToken] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!captchaSiteKey) return;
    let alive = true;
    let id: string | undefined;
    const set = (t: string) => {
      if (!alive) return;
      setToken(t);
      notify.current?.(t);
    };
    loadTurnstile()
      .then(() => {
        if (!alive || !box.current || !window.turnstile) return;
        id = window.turnstile.render(box.current, {
          sitekey: captchaSiteKey,
          language: "pt-br",
          theme: "light",
          size: "flexible",
          callback: (t: string) => {
            setFailed(false);
            set(t);
          },
          "expired-callback": () => set(""),
          "error-callback": () => {
            set("");
            setFailed(true);
            return true; // erro tratado aqui; a caixa tenta de novo sozinha
          },
        });
      })
      .catch(() => alive && setFailed(true));

    // a prova vale uma vez só: a cada envio, pede outra. Assim, se o envio der erro (senha errada, por exemplo) e a
    // página não recarregar (Server Action), a próxima tentativa já tem prova nova. O formulário lê o campo no
    // momento do envio, antes deste reset (setTimeout).
    const form = box.current?.closest("form");
    const onSubmit = () =>
      setTimeout(() => {
        if (!alive || !id) return;
        set("");
        window.turnstile?.reset(id);
      }, 0);
    form?.addEventListener("submit", onSubmit);

    return () => {
      alive = false;
      form?.removeEventListener("submit", onSubmit);
      if (id) window.turnstile?.remove(id);
    };
  }, []);

  if (!captchaSiteKey) return null;
  return (
    <div className={className}>
      <input type="hidden" name={CAPTCHA_FIELD} value={token} />
      <div ref={box} className="min-h-16.25" />
      {failed && (
        <p className="mt-1 text-xs text-red">
          A verificação “Não sou um robô” não carregou. Confira a internet e recarregue a página.
        </p>
      )}
    </div>
  );
}
