"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { fmtDate } from "@/lib/format";

type Notification = {
  id: string;
  kind: "order" | "support" | "stock";
  title: string;
  body: string | null;
  link: string | null;
  created_at: string;
  read_at: string | null;
};

function BellIcon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 9a6 6 0 1 1 12 0c0 4.2 1.6 6 2.4 6.8.3.3.1.7-.3.7H3.9c-.4 0-.6-.4-.3-.7C4.4 15 6 13.2 6 9z" />
      <path d="M10 19.5a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

const KIND_ICON: Record<Notification["kind"], { icon: string; bg: string }> = {
  order: { icon: "📦", bg: "bg-bg" },
  support: { icon: "🛠️", bg: "bg-blue-50" },
  stock: { icon: "⚡", bg: "bg-green/10" }, // avise-me: voltou ao estoque
};

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : d < 7 ? `há ${d} dias` : fmtDate(iso);
}

/**
 * Sininho do cliente: respostas de suporte, mudanças de status dos pedidos e avise-me (voltou ao estoque).
 * As notificações são criadas pelo banco; aqui elas chegam em tempo real (Realtime)
 * e, de reforço, são conferidas de novo quando a pessoa volta para a aba.
 */
export function NotificationsBell({ userId }: { userId: string }) {
  const router = useRouter();
  const supabase = useRef(createClient()).current;
  const [items, setItems] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const [ring, setRing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = items.filter((n) => !n.read_at).length;

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("notifications")
      .select("id, kind, title, body, link, created_at, read_at")
      .order("created_at", { ascending: false })
      .limit(20);
    if (data) setItems(data as Notification[]);
  }, [supabase]);

  // carga inicial, tempo real e reforço ao voltar para a aba
  useEffect(() => {
    void load();
    const channel = supabase
      .channel(`notif-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload) => {
        setItems((list) => [payload.new as Notification, ...list.filter((n) => n.id !== (payload.new as Notification).id)].slice(0, 20));
        setRing(true);
        setTimeout(() => setRing(false), 1200);
        router.refresh(); // atualiza status de pedido/chamado na tela, se estiver aberta
      })
      .subscribe();
    const onFocus = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      void supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [supabase, userId, load, router]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    const now = new Date().toISOString();
    setItems((list) => list.map((n) => (ids.includes(n.id) ? { ...n, read_at: now } : n)));
    await supabase.from("notifications").update({ read_at: now }).in("id", ids);
  }

  function openItem(n: Notification) {
    void markRead(n.read_at ? [] : [n.id]);
    setOpen(false);
    if (n.link) router.push(n.link);
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notificações${unread ? `, ${unread} não lida${unread > 1 ? "s" : ""}` : ""}`}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-[19px] text-ink/80 hover:bg-black/[.05]"
      >
        <span className={`inline-flex origin-top ${ring ? "motion-safe:animate-[bellRing_.9s_ease-in-out]" : ""}`}>
          <BellIcon />
        </span>
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notificações"
          className="absolute right-[-44px] top-11 z-50 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-[22px] bg-white text-ink shadow-[0_24px_60px_-18px_rgba(20,22,26,.45)] ring-1 ring-black/5 motion-safe:animate-[sheetUp_.2s_ease-out] sm:right-0"
        >
          <div className="flex items-center justify-between border-b border-line-2 px-4 py-3">
            <b className="font-display text-[15px]">Notificações</b>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void markRead(items.filter((n) => !n.read_at).map((n) => n.id))}
                className="text-[12.5px] font-medium text-blue-700 hover:underline"
              >
                Marcar todas como lidas
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <div className="text-3xl">🔔</div>
              <p className="mt-2 text-[14px] font-semibold">Nada por aqui ainda</p>
              <p className="mt-1 text-[13px] text-muted">Avisamos aqui quando seu pedido mudar de status, o suporte responder ou um produto que você pediu voltar ao estoque.</p>
            </div>
          ) : (
            <ul className="max-h-[min(420px,70vh)] overflow-y-auto overscroll-contain">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openItem(n)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-bg ${n.read_at ? "" : "bg-blue-50/70"}`}
                  >
                    <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[17px] ${(KIND_ICON[n.kind] ?? KIND_ICON.order).bg}`}>
                      {(KIND_ICON[n.kind] ?? KIND_ICON.order).icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className={`block text-[14px] leading-snug ${n.read_at ? "font-medium" : ""}`}>{n.title}</b>
                      {n.body && <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted">{n.body}</span>}
                      <span className="mt-1 block text-[11.5px] text-muted">{ago(n.created_at)}</span>
                    </span>
                    {!n.read_at && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue" aria-label="Não lida" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
