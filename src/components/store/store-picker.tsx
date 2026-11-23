"use client";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { chooseSiteStore, storesForCep, type StoreForCep } from "@/app/(loja)/actions";
import { formatCep } from "@/lib/cep";
import { brl } from "@/lib/format";
import { STORE_LATER_KEY, STORE_PICKER_EVENT } from "@/lib/store-gate";
import { nearest } from "@/lib/geo";

export type PickerStore = {
  id: string;
  name: string;
  city: string;
  address: string;
  hours: string;
  pickup: boolean;
  /** posição no mapa (0050), para "Usar minha localização" */
  lat: number | null;
  lng: number | null;
};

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
  // 1ª visita em 2 passos (ROADMAP A2): "O que você procura?" (área) → "Onde você está?" (loja)
  const [step, setStep] = useState<"area" | "store">("store");
  const router = useRouter();
  const current = stores.find((s) => s.id === currentId) ?? stores[0];
  const pathname = usePathname();
  const params = useSearchParams();
  const fromCheckout = params.get("loja") === "confirmar";
  const here = fromCheckout ? "/checkout" : `${pathname}${params.size ? `?${params}` : ""}`;

  const show = (m: Mode) => {
    setMode(m);
    // sem área escolhida ainda (nem pela página em que chegou): começa pelo passo da área
    setStep(m === "first" && !/(?:^|; )area=/.test(document.cookie) ? "area" : "store");
    setOpen(true);
  };

  const pickArea = (a: "solar" | "mobilidade") => {
    document.cookie = `area=${a}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setStep("store");
    router.push(a === "solar" ? "/energia-solar" : "/");
    router.refresh();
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

  const title = mode === "first" && step === "area" ? "O que você procura?" : mode === "first" ? "Onde você está?" : mode === "confirm" ? "Confirme a sua loja" : "Escolha a sua loja";
  const intro =
    mode === "first" && step === "area"
      ? "Escolha por onde começar. Dá para trocar a qualquer momento, no topo do site."
      : mode === "first"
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

            {mode === "first" && step === "area" ? (
              <div className="mt-5 grid gap-3">
                {([
                  { a: "solar", icon: "☀️", t: "Energia solar", d: "Kits com instalação completa. Orçamento pelo WhatsApp." },
                  { a: "mobilidade", icon: "🛵", t: "Mobilidade elétrica", d: "Patinetes, bikes, motos e triciclos elétricos." },
                ] as const).map((o) => (
                  <button
                    key={o.a}
                    type="button"
                    onClick={() => pickArea(o.a)}
                    className="flex items-center gap-4 rounded-2xl border-[1.5px] border-line p-4 text-left transition hover:border-brand hover:bg-brand-50"
                  >
                    <span className="text-[36px] leading-none">{o.icon}</span>
                    <span>
                      <b className="block text-[16.5px]">{o.t}</b>
                      <span className="text-[13.5px] text-muted">{o.d}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
            <>
            <CepFinder here={here} currentId={current.id} confirmed={confirmed} onPick={() => setOpen(false)} />
            <LocationFinder stores={stores} here={here} currentId={current.id} confirmed={confirmed} onPick={() => setOpen(false)} />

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
            </>
            )}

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

/** "Usar minha localização" (ROADMAP A3b): loja mais perto, calculada aqui no aparelho (nada vai para o servidor). */
function LocationFinder({
  stores, here, currentId, confirmed, onPick,
}: { stores: PickerStore[]; here: string; currentId: string; confirmed: boolean; onPick: () => void }) {
  const [state, setState] = useState<
    { kind: "idle" } | { kind: "busy" } | { kind: "error"; text: string } | { kind: "found"; store: PickerStore; km: number }
  >({ kind: "idle" });
  const located = stores.flatMap((s) => (s.lat != null && s.lng != null ? [{ ...s, lat: s.lat, lng: s.lng }] : []));
  if (!located.length) return null;

  function locate() {
    if (!("geolocation" in navigator)) {
      setState({ kind: "error", text: "Este aparelho não informa a localização. Use o CEP ou escolha na lista." });
      return;
    }
    setState({ kind: "busy" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const n = nearest(located, { lat: pos.coords.latitude, lng: pos.coords.longitude });
        setState(n ? { kind: "found", store: n.item, km: n.km } : { kind: "error", text: "Não achamos uma loja perto. Escolha na lista." });
      },
      (err) =>
        setState({
          kind: "error",
          text:
            err.code === err.PERMISSION_DENIED
              ? "Sem permissão para ver a localização. Use o CEP ou escolha na lista."
              : "Não deu para pegar a localização agora. Use o CEP ou escolha na lista.",
        }),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 } // sempre a posição atual (não reaproveita a última),
    );
  }

  const km = state.kind === "found" ? (state.km < 1 ? "menos de 1 km" : `cerca de ${Math.round(state.km)} km`) : "";
  return (
    <div className="mt-2 rounded-2xl bg-bg p-4">
      {state.kind !== "found" && (
        <button
          type="button"
          onClick={locate}
          disabled={state.kind === "busy"}
          className="w-full rounded-full border border-line bg-white px-4 py-2.5 text-[13.5px] font-semibold disabled:opacity-60"
        >
          {state.kind === "busy" ? "Procurando a loja mais perto…" : "📍 Usar minha localização"}
        </button>
      )}
      {state.kind === "error" && <p className="mt-2 text-[13px] text-muted">{state.text}</p>}
      {state.kind === "found" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span>
            📍 Mais perto de você: <b>{state.store.name}</b> · {km}
          </span>
          {state.store.id === currentId && confirmed ? (
            <span className="font-semibold text-blue-700">✓ já é a sua</span>
          ) : (
            <form action={chooseSiteStore} onSubmit={onPick}>
              <input type="hidden" name="store" value={state.store.id} />
              <input type="hidden" name="next" value={here} />
              <button className="font-semibold text-blue-700 hover:underline">
                {state.store.id === currentId ? "Confirmar esta loja" : "Escolher esta loja"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
