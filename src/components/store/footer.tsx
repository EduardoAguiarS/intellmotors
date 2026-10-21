import Link from "next/link";
import { STORE, waLink } from "@/lib/store";
import { Logo } from "./header";

export function StoreFooter() {
  return (
    <footer className="mt-20 border-t border-line bg-white pb-7 pt-12 text-[13.5px] text-ink-2">
      <div className="mx-auto grid max-w-[1240px] gap-7 px-6 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo className="text-lg" />
          <p className="mt-3 max-w-[320px] text-muted">
            Mobilidade urbana elétrica em Presidente Venceslau e região. Parte do grupo Intell Solar.
          </p>
        </div>
        <div>
          <h4 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-muted">Loja</h4>
          <Link href="/catalogo" className="block py-1 hover:text-brand-700">Todos os produtos</Link>
          <Link href="/catalogo?ofertas=1" className="block py-1 hover:text-brand-700">Ofertas</Link>
          <Link href="/carrinho" className="block py-1 hover:text-brand-700">Carrinho</Link>
        </div>
        <div>
          <h4 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-muted">Atendimento</h4>
          <a href={waLink("Olá! Vim pelo site da Intell Motors.")} target="_blank" rel="noopener" className="block py-1 hover:text-brand-700">
            WhatsApp {STORE.whatsappDisplay}
          </a>
          <span className="block py-1">{STORE.hours}</span>
          <span className="block py-1">{STORE.address}</span>
        </div>
        <div>
          <h4 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-muted">Pagamento</h4>
          <div className="flex flex-wrap gap-1.5">
            {["Pix", "Visa", "Master", "Elo", "Mercado Pago"].map((p) => (
              <span key={p} className="rounded-full bg-line-2 px-2.5 py-1 text-xs font-semibold">{p}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="mx-auto mt-8 max-w-[1240px] border-t border-line px-6 pt-5 text-xs text-muted">
        © {new Date().getFullYear()} {STORE.name} · {STORE.address}
      </div>
    </footer>
  );
}

export function WhatsAppFloat() {
  return (
    <a
      href={waLink("Olá! Vim pelo site da Intell Motors.")}
      target="_blank"
      rel="noopener"
      className="fixed bottom-5 right-5 z-50 flex h-[54px] items-center gap-2 rounded-full bg-[#25D366] pl-4 pr-5 text-sm font-bold text-white shadow-[0_14px_34px_-8px_rgba(37,211,102,.7)] transition hover:-translate-y-0.5"
    >
      💬 <span className="hidden sm:inline">Fale conosco</span>
    </a>
  );
}
