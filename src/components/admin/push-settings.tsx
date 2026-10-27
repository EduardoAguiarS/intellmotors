"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { removeSubscription, saveSubscription, sendTest, setTopicMuted } from "@/app/admin/notificacoes/actions";
import { OPEN_INSTALL_EVENT, isStandaloneApp } from "./install-app";

/*
 * Ativar notificações neste aparelho + escolher os tipos.
 * Situações: sem suporte · iPhone sem o app instalado (a Apple só libera push no app da tela de início) ·
 * bloqueado nas configurações · desativado · ativado.
 */

type Topic = { id: string; label: string; icon: string; hint: string; muted: boolean };
type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function currentState(): Promise<{ state: State; sub: PushSubscription | null }> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return { state: isIos() && !isStandaloneApp() ? "ios-install" : "unsupported", sub: null };
  if (isIos() && !isStandaloneApp()) return { state: "ios-install", sub: null };
  if (Notification.permission === "denied") return { state: "denied", sub: null };
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return { state: sub && Notification.permission === "granted" ? "on" : "off", sub };
}

export function PushSettings({ vapidKey, topics }: { vapidKey: string | null; topics: Topic[] }) {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [muted, setMuted] = useState(() => new Set(topics.filter((t) => t.muted).map((t) => t.id)));
  const [pending, start] = useTransition();

  useEffect(() => {
    void currentState().then(({ state, sub }) => {
      setState(state);
      // aparelho já inscrito: garante que está ligado à conta de quem está usando agora
      if (sub) void saveSubscription(sub.toJSON(), navigator.userAgent);
    });
  }, []);

  function enable() {
    setMsg(null);
    start(async () => {
      if (!vapidKey) return setMsg({ ok: false, text: "As chaves de notificação ainda não foram configuradas (ver documentação)." });
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey).buffer as ArrayBuffer }));
        const r = await saveSubscription(sub.toJSON(), navigator.userAgent);
        if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Não foi possível ativar." });
        setState("on");
        setMsg({ ok: true, text: "Pronto! Este aparelho vai receber os avisos. Toque em “Enviar teste” para conferir." });
      } catch (e) {
        console.error(e);
        setMsg({ ok: false, text: "Não foi possível ativar neste navegador. Tente pelo app instalado." });
      }
    });
  }

  function disable() {
    setMsg(null);
    start(async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removeSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    });
  }

  function test() {
    setMsg(null);
    start(async () => setMsg(await sendTest().then((r) => ({ ok: r.ok, text: r.message }))));
  }

  function toggle(id: string) {
    const next = new Set(muted);
    const willMute = !next.has(id);
    if (willMute) next.add(id);
    else next.delete(id);
    setMuted(next);
    start(() => setTopicMuted(id, willMute));
  }

  return (
    <div className="space-y-5">
      {/* este aparelho */}
      <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
        <h2 className="font-display text-[15px] font-semibold">Este aparelho</h2>

        {state === "loading" && <p className="mt-2 text-sm text-muted">Verificando…</p>}

        {state === "unsupported" && (
          <p className="mt-2 text-sm text-muted">Este navegador não recebe notificações. No celular, use o app do painel instalado (Chrome no Android, Safari no iPhone).</p>
        )}

        {state === "ios-install" && (
          <div className="mt-2 text-sm text-ink-2">
            <p>No iPhone, as notificações só funcionam com o <b>painel instalado na tela de início</b> (exigência da Apple, iOS 16.4 ou mais novo).</p>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event(OPEN_INSTALL_EVENT))}
              className="mt-3 min-h-11 rounded-full bg-blue-600 px-5 text-[14px] font-semibold text-white"
            >
              📲 Como instalar
            </button>
            <p className="mt-2 text-xs text-muted">Depois de instalar, abra o painel pelo ícone e volte aqui em Mais → Notificações.</p>
          </div>
        )}

        {state === "denied" && (
          <p className="mt-2 rounded-xl bg-amber/10 px-3.5 py-3 text-sm text-[#6b4300]">
            As notificações estão <b>bloqueadas</b> para o painel neste aparelho. Libere em Ajustes do celular → Notificações → Painel Intell (ou nas
            configurações do site no navegador) e volte aqui.
          </p>
        )}

        {state === "off" && (
          <div className="mt-2">
            <p className="text-sm text-muted">Receba pedido pago, chamado novo e alertas de estoque mesmo com o painel fechado.</p>
            <button type="button" onClick={enable} disabled={pending} className="mt-3 min-h-11 w-full rounded-full bg-blue-600 px-5 text-[15px] font-semibold text-white disabled:opacity-60 sm:w-auto">
              {pending ? "Ativando…" : "🔔 Ativar notificações"}
            </button>
          </div>
        )}

        {state === "on" && (
          <div className="mt-2">
            <p className="flex items-center gap-2 text-sm font-medium text-green">
              <span className="h-2 w-2 rounded-full bg-green" /> Notificações ativas neste aparelho
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={test} disabled={pending} className="min-h-10 rounded-full border border-line bg-white px-4 text-[13.5px] font-semibold disabled:opacity-60">
                Enviar teste
              </button>
              <button type="button" onClick={disable} disabled={pending} className="min-h-10 rounded-full px-4 text-[13.5px] font-medium text-red disabled:opacity-60">
                Desativar neste aparelho
              </button>
            </div>
          </div>
        )}

        {msg && <p className={`mt-3 text-[13px] font-medium ${msg.ok ? "text-green" : "text-red"}`}>{msg.text}</p>}
      </section>

      {/* tipos */}
      <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
        <h2 className="font-display text-[15px] font-semibold">O que você quer receber</h2>
        <p className="mt-0.5 text-[13px] text-muted">Vale para todos os seus aparelhos. Só aparecem as áreas que o seu cargo vê.</p>
        {topics.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Seu cargo não tem áreas com notificação. Fale com o administrador.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line-2">
            {topics.map((t) => {
              const on = !muted.has(t.id);
              return (
                <li key={t.id}>
                  <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2.5">
                    <span className="text-[20px]" aria-hidden>{t.icon}</span>
                    <span className="min-w-0 flex-1">
                      <b className="block text-[14px]">{t.label}</b>
                      <span className="block text-xs text-muted">{t.hint}</span>
                    </span>
                    <input type="checkbox" checked={on} onChange={() => toggle(t.id)} className="peer sr-only" />
                    <span className="relative h-7 w-12 shrink-0 rounded-full bg-[#d7dae0] transition peer-checked:bg-green after:absolute after:left-[3px] after:top-[3px] after:h-[22px] after:w-[22px] after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Lembrete no Painel inicial: aparece só quando dá para ativar e ainda não foi ativado/recusado. */
export function PushNudge() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    void currentState().then(({ state }) => setShow(state === "off" && Notification.permission === "default"));
  }, []);
  if (!show) return null;
  return (
    <Link
      href="/admin/notificacoes"
      className="mb-4 flex min-h-12 items-center gap-3 rounded-2xl bg-blue-50 px-4 py-3 text-sm text-blue-800 transition active:opacity-70"
    >
      <span className="text-[20px]">🔔</span>
      <span className="flex-1">
        <b>Ative as notificações</b> e fique sabendo na hora de pedido pago, chamado novo e estoque.
      </span>
      <span aria-hidden className="opacity-50">›</span>
    </Link>
  );
}
