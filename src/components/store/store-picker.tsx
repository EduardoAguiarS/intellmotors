"use client";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { chooseSiteStore, storesForCep, type StoreForCep } from "@/app/(loja)/actions";
import { formatCep } from "@/lib/cep";
import { brl } from "@/lib/format";

export type PickerStore = { id: string; name: string; city: string; address: string; hours: string; pickup: boolean };

/**
 * "📍 Sua loja" (multiloja, etapa 4b): mostra a loja do site e abre a lista para trocar, com a busca
 * "Quem entrega no meu CEP?". Só aparece quando há duas ou mais lojas vendendo pelo site.
 * Trocar recarrega a MESMA página (estoque, entrega e WhatsApp passam a ser da loja escolhida).
 */
export function StorePicker({ stores, currentId }: { stores: PickerStore[]; currentId: string }) {
  const [open, setOpen] = useState(false);
  const current = stores.find((s) => s.id === currentId) ?? stores[0];
  const pathname = usePathname();
  const params = useSearchParams();
  const here = `${pathname}${params.size ? `?${params}` : ""}`;

  // fecha com Esc; trava a rolagem da página enquanto a lista está aberta
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 font-medium text-blue-800 hover:underline">
        📍 Sua loja: <b className="font-semibold">{current.name}</b> <span className="text-blue-700 underline-offset-2">· Trocar</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label="Escolher a loja"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full overflow-y-auto rounded-t-[28px] bg-white p-5 text-left text-ink shadow-2xl sm:max-w-[480px] sm:rounded-[28px] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[22px] font-semibold">Escolha a sua loja</h2>
                <p className="mt-1 text-[13.5px] text-muted">O estoque, a entrega e o WhatsApp do site passam a ser da loja escolhida.</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[22px] text-muted hover:bg-bg"
              >
                ×
              </button>
            </div>

            <CepFinder here={here} currentId={current.id} onPick={() => setOpen(false)} />

            <ul className="mt-4 space-y-2">
              {stores.map((s) => {
                const isCurrent = s.id === current.id;
                return (
                  <li key={s.id} className={`rounded-2xl border p-4 ${isCurrent ? "border-blue-300 bg-blue-50/60" : "border-line"}`}>
                    <b className="block text-[15px]">{s.name}</b>
                    <span className="mt-0.5 block text-[13px] text-muted">{s.address}</span>
                    <span className="block text-[12.5px] text-muted">{s.hours}{s.pickup ? " · retirada na loja" : ""}</span>
                    {isCurrent ? (
                      <span className="mt-2 inline-block text-[13px] font-semibold text-blue-700">✓ Loja escolhida</span>
                    ) : (
                      <form action={chooseSiteStore} onSubmit={() => setOpen(false)} className="mt-2">
                        <input type="hidden" name="store" value={s.id} />
                        <input type="hidden" name="next" value={here} />
                        <button className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white hover:bg-black">Escolher esta loja</button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

/** "Quem entrega no meu CEP?" */
function CepFinder({ here, currentId, onPick }: { here: string; currentId: string; onPick: () => void }) {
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
          Nenhuma loja entrega{res.city ? ` em ${res.city}` : " nesse CEP"} ainda. Você pode retirar na loja ou consultar a entrega pelo WhatsApp.
        </p>
      )}
      {res && "stores" in res && res.stores.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {res.stores.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span>
                🚚 <b>{s.name}</b> entrega · {s.feeCents ? brl(s.feeCents) : "grátis"}
              </span>
              {s.id === currentId ? (
                <span className="font-semibold text-blue-700">✓ já é a sua</span>
              ) : (
                <form action={chooseSiteStore} onSubmit={onPick}>
                  <input type="hidden" name="store" value={s.id} />
                  <input type="hidden" name="next" value={here} />
                  <button className="font-semibold text-blue-700 hover:underline">Comprar nesta loja</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
