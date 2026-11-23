"use client";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { chooseSiteStore, storesForCep, type StoreForCep } from "@/app/(loja)/actions";
import { formatCep } from "@/lib/cep";
import { brl } from "@/lib/format";
import { STORE_LATER_KEY, STORE_PICKER_EVENT } from "@/lib/store-gate";

export type PickerStore = { id: string; name: string; city: string; address: string; hours: string; pickup: boolean };

type Mode = "first" | "confirm" | "change";

/** Páginas onde a janela da 1ª visita não abre sozinha (página de uma loja, login, termos, conta, pedido). */
const NO_AUTO_OPEN = ["/lojas", "/entrar", "/aceitar-termos", "/privacidade", "/termos", "/trocas-e-devolucoes", "/garantia", "/conta", "/pedido"];
/** a janela de abertura (story) da home: a da loja espera ela fechar */
const STORY = '[role="dialog"][aria-label="Novidade da loja"]';

/**
 * "📍 Sua loja" (multiloja 4b + ROADMAP A3, 22/11). Só existe com duas ou mais lojas vendendo pelo site.
 * - Sem loja CONFIRMADA (cookie deste aparelho ou loja preferida da conta): abre sozinha na 1ª visita ("Onde você
 *   está?", com "Só olhando"; espera o story da home fechar) e abre "Confirme a sua loja" antes de WhatsApp
 *   (qualquer link), sacola (askStore) e checkout (?loja=confirmar). Na página de uma loja (/lojas/...) o WhatsApp
 *   já é dela: não pergunta.
 * - Trocar/confirmar recarrega a MESMA página (estoque, entrega e WhatsApp passam a ser da loja escolhida).
 */
export function StorePicker({ stores, currentId, confirmed }: { stores: PickerStore[]; currentId: string; confirmed: boolean }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("change");
  const current = stores.find((s) => s.id === currentId) ?? stores[0];
  const pathname = usePathname();
  const params = useSearchParams();
  const fromCheckout = params.get("loja") === "confirmar";
  const here = fromCheckout ? "/checkout" : `${pathname}${params.size ? `?${params}` : ""}`;

  const show = (m: Mode) => {
    setMode(m);
    setOpen(true);
  };

  // 1ª visita (ou vindo do checkout): abre sozinha, depois que o story da home fechar
  useEffect(() => {
    if (confirmed) return;
    if (fromCheckout) return show("confirm");
    if (sessionStorage.getItem(STORE_LATER_KEY)) return;
    if (NO_AUTO_OPEN.some((p) => pathname.startsWith(p))) return;
    const t = setInterval(() => {
      if (document.querySelector(STORY)) return;
      clearInterval(t);
      show("first");
    }, 700);
    return () => clearInterval(t);
  }, [confirmed, fromCheckout, pathname]);

  // pedidos de confirmação: askStore() (sacola) e qualquer link de WhatsApp
  useEffect(() => {
    if (confirmed) return;
    const onAsk = () => show("confirm");
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || !/api\.whatsapp\.com\/send|wa\.me\//.test(a.href)) return;
      if (window.location.pathname.startsWith("/lojas")) return; // página de uma loja: o WhatsApp já é dela
      e.preventDefault();
      e.stopPropagation();
      show("confirm");
    };
    window.addEventListener(STORE_PICKER_EVENT, onAsk);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener(STORE_PICKER_EVENT, onAsk);
      document.removeEventListener("click", onClick, true);
    };
  }, [confirmed]);

  // fecha com Esc; trava a rolagem da página enquanto a janela está aberta
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  });

  function close() {
    if (mode === "first") sessionStorage.setItem(STORE_LATER_KEY, "1");
    setOpen(false);
  }

  const title = mode === "first" ? "Onde você está?" : mode === "confirm" ? "Confirme a sua loja" : "Escolha a sua loja";
  const intro =
    mode === "first"
      ? "Escolha a loja mais perto de você: o estoque, a entrega e o WhatsApp do site passam a ser dela."
      : mode === "confirm"
        ? "Antes de continuar, escolha de qual loja você quer comprar ou falar. O estoque e o WhatsApp mudam conforme a loja."
        : "O estoque, a entrega e o WhatsApp do site passam a ser da loja escolhida.";

  return (
    <>
      <button type="button" onClick={() => show(confirmed ? "change" : "confirm")} className="inline-flex items-center gap-1.5 font-medium text-blue-800 hover:underline">
        {confirmed ? (
          <>
            📍 Sua loja: <b className="font-semibold">{current.name}</b> <span className="text-blue-700 underline-offset-2">· Trocar</span>
          </>
        ) : (
          <>
            📍 Vendo a loja: <b className="font-semibold">{current.name}</b> <span className="text-blue-700 underline-offset-2">· Confirmar</span>
          </>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center" onClick={close}>
          <div
            role="dialog"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full overflow-y-auto rounded-t-[28px] bg-white p-5 text-left text-ink shadow-2xl sm:max-w-[480px] sm:rounded-[28px] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[22px] font-semibold">{title}</h2>
                <p className="mt-1 text-[13.5px] text-muted">{intro}</p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fechar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[22px] text-muted hover:bg-bg"
              >
                ×
              </button>
            </div>

            <CepFinder here={here} currentId={current.id} confirmed={confirmed} onPick={() => setOpen(false)} />

            <ul className="mt-4 space-y-2">
              {stores.map((s) => {
                const isCurrent = s.id === current.id;
                return (
                  <li key={s.id} className={`rounded-2xl border p-4 ${isCurrent ? "border-blue-300 bg-blue-50/60" : "border-line"}`}>
                    <b className="block text-[15px]">{s.name}</b>
                    <span className="mt-0.5 block text-[13px] text-muted">{s.address}</span>
                    <span className="block text-[12.5px] text-muted">{s.hours}{s.pickup ? " · retirada na loja" : ""}</span>
                    {isCurrent && confirmed ? (
                      <span className="mt-2 inline-block text-[13px] font-semibold text-blue-700">✓ Loja escolhida</span>
                    ) : (
                      <form action={chooseSiteStore} onSubmit={() => setOpen(false)} className="mt-2">
                        <input type="hidden" name="store" value={s.id} />
                        <input type="hidden" name="next" value={here} />
                        <button className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white hover:bg-black">
                          {isCurrent ? "Confirmar esta loja" : "Escolher esta loja"}
                        </button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>

            {mode === "first" && (
              <button type="button" onClick={close} className="mt-4 w-full rounded-full py-2.5 text-[14px] font-semibold text-muted hover:bg-bg">
                Só olhando
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** "Quem entrega no meu CEP?" */
function CepFinder({ here, currentId, confirmed, onPick }: { here: string; currentId: string; confirmed: boolean; onPick: () => void }) {
  const [cep, setCep] = useState("");
  const [res, setRes] = useState<{ stores: StoreForCep[]; city: string | null } | { error: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="mt-4 rounded-2xl bg-bg p-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await storesForCep(cep);
            setRes(r.ok ? { stores: r.stores, city: r.city } : { error: r.error });
          });
        }}
      >
        <input
          value={cep}
          onChange={(e) => setCep(formatCep(e.target.value))}
          inputMode="numeric"
          placeholder="Seu CEP: quem entrega?"
          aria-label="Seu CEP"
          className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
        />
        <button disabled={pending} className="rounded-full border border-line bg-white px-4 text-[13px] font-semibold disabled:opacity-60">
          {pending ? "…" : "Buscar"}
        </button>
      </form>
      {res && "error" in res && <p className="mt-2 text-[13px] text-red">{res.error}</p>}
      {res && "stores" in res && res.stores.length === 0 && (
        <p className="mt-2 text-[13px] text-muted">
          Nenhuma loja entrega{res.city ? ` em ${res.city}` : " nesse CEP"} ainda. Você pode retirar na loja ou escolher uma loja da lista abaixo.
        </p>
      )}
      {res && "stores" in res && res.stores.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {res.stores.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span>
                🚚 <b>{s.name}</b> entrega · {s.feeCents ? brl(s.feeCents) : "grátis"}
              </span>
              {s.id === currentId && confirmed ? (
                <span className="font-semibold text-blue-700">✓ já é a sua</span>
              ) : (
                <form action={chooseSiteStore} onSubmit={onPick}>
                  <input type="hidden" name="store" value={s.id} />
                  <input type="hidden" name="next" value={here} />
                  <button className="font-semibold text-blue-700 hover:underline">
                    {s.id === currentId ? "Confirmar esta loja" : "Comprar nesta loja"}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
