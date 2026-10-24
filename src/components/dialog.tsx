"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/*
 * Janelas de confirmação e aviso no visual do site (no lugar do confirm/alert do navegador).
 *
 *   if (await confirmDialog({ title: "Excluir este banner?", tone: "danger", confirmText: "Excluir" })) { ... }
 *   await alertDialog({ title: "Pronto!", message: "..." });
 *
 * O <DialogHost /> fica no layout raiz e mostra uma janela por vez.
 */

export type DialogOptions = {
  title: string;
  message?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  /** danger = ação que apaga/cancela (botão vermelho) */
  tone?: "default" | "danger";
};

type Request = DialogOptions & { kind: "confirm" | "alert"; resolve: (ok: boolean) => void };

let push: ((r: Request) => void) | null = null;
const queue: Request[] = [];

function open(r: Request) {
  if (push) push(r);
  else queue.push(r); // host ainda não montou: mostra assim que montar
}

export function confirmDialog(opts: DialogOptions | string): Promise<boolean> {
  const o = typeof opts === "string" ? guess(opts) : opts;
  return new Promise((resolve) => open({ ...o, kind: "confirm", resolve }));
}

export function alertDialog(opts: DialogOptions | string): Promise<void> {
  const o = typeof opts === "string" ? { title: opts } : opts;
  return new Promise((resolve) => open({ ...o, kind: "alert", resolve: () => resolve() }));
}

/** A partir de uma frase ("Excluir este banner?"), escolhe o tom e o texto do botão. */
function guess(text: string): DialogOptions {
  const m = text.match(/^(excluir|remover|cancelar|apagar|recusar|desativar)/i);
  if (m) {
    const verb = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
    return { title: text, tone: "danger", confirmText: verb === "Cancelar" ? "Sim, cancelar" : verb, cancelText: "Voltar" };
  }
  return { title: text };
}

function Icon({ tone, kind }: { tone: DialogOptions["tone"]; kind: Request["kind"] }) {
  const danger = tone === "danger";
  return (
    <span
      className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[22px] ${
        danger ? "bg-red/10 text-red" : kind === "alert" ? "bg-green/10 text-green" : "bg-brand-50 text-brand-700"
      }`}
      aria-hidden
    >
      {danger ? (
        <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
        </svg>
      ) : kind === "alert" ? (
        <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      ) : (
        <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden>
          <path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

export function DialogHost() {
  const [current, setCurrent] = useState<Request | null>(null);
  const pending = useRef<Request[]>([]);
  const confirmBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    push = (r) => {
      setCurrent((cur) => {
        if (cur) {
          pending.current.push(r);
          return cur;
        }
        return r;
      });
    };
    while (queue.length) push(queue.shift()!);

    // rede de segurança: qualquer alert() esquecido no código também ganha a janela do site
    const nativeAlert = window.alert;
    window.alert = (m?: unknown) => void alertDialog({ title: String(m ?? "") });
    return () => {
      push = null;
      window.alert = nativeAlert;
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    confirmBtn.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  function close(ok: boolean) {
    if (!current) return;
    current.resolve(ok);
    setCurrent(pending.current.shift() ?? null);
  }

  if (!current) return null;
  const danger = current.tone === "danger";
  const isConfirm = current.kind === "confirm";

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-[#14161A]/45 p-4 backdrop-blur-sm motion-safe:animate-[loaderIn_.15s_ease-out] sm:items-center"
      onClick={() => close(false)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dlg-title"
        className="w-full max-w-[400px] rounded-[26px] bg-white p-6 text-center shadow-[0_30px_80px_-30px_rgba(20,22,26,.6)] motion-safe:animate-[heroIn_.2s_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        <Icon tone={current.tone} kind={current.kind} />
        <h2 id="dlg-title" className="font-display mt-4 text-[19px] font-semibold leading-snug text-ink">
          {current.title}
        </h2>
        {current.message && <div className="mt-2 text-[14px] leading-relaxed text-muted [overflow-wrap:anywhere]">{current.message}</div>}

        <div className={`mt-6 grid gap-2 ${isConfirm ? "grid-cols-2" : ""}`}>
          {isConfirm && (
            <button
              type="button"
              onClick={() => close(false)}
              className="rounded-full border border-line bg-white py-3 text-[14px] font-semibold text-ink-2 transition hover:border-ink"
            >
              {current.cancelText ?? "Cancelar"}
            </button>
          )}
          <button
            ref={confirmBtn}
            type="button"
            onClick={() => close(true)}
            className={`rounded-full py-3 text-[14px] font-semibold text-white transition ${
              danger ? "bg-red hover:brightness-95" : "bg-ink hover:bg-brand hover:text-[#14161A]"
            }`}
          >
            {current.confirmText ?? (isConfirm ? "Confirmar" : "Entendi")}
          </button>
        </div>
      </div>
    </div>
  );
}
