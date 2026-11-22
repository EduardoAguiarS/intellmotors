import Link from "next/link";
import type { Metadata } from "next";
import { waLink } from "@/lib/store";
import { getOnlineStores, getSiteStore, storeContact } from "@/lib/site-store";

/* Lista das lojas que vendem pelo site (multiloja fase 3). Cada uma tem a sua página em /lojas/[slug]. */

export const metadata: Metadata = {
  title: "Nossas lojas",
  description: "Endereço, horário e WhatsApp das lojas Intell Solar & Motors. Test drive, assistência e retirada na loja.",
  alternates: { canonical: "/lojas" },
};

export default async function LojasPage() {
  const [stores, current] = await Promise.all([getOnlineStores(), getSiteStore()]);
  const multi = stores.length > 1;

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      <div className="mt-6 text-[13px] text-muted">
        <Link href="/" className="hover:text-ink">Início</Link> › Lojas
      </div>

      <h1 className="font-display mt-4 text-[clamp(28px,3.4vw,38px)] font-semibold leading-tight">Nossas lojas</h1>
      <p className="mt-2 max-w-xl text-[15px] text-muted">
        Venha conhecer os modelos, fazer um test drive ou levar seu elétrico para revisão.
      </p>

      {stores.length === 0 ? (
        <p className="mt-8 rounded-3xl bg-white px-6 py-12 text-center text-sm text-muted">Nenhuma loja disponível no momento.</p>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((s) => {
            const c = storeContact(s);
            const mine = multi && current?.id === s.id;
            return (
              <div key={s.id} className="flex flex-col rounded-[28px] bg-white p-6">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-[21px] font-semibold leading-tight">{s.name}</h2>
                  {mine && (
                    <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-[12px] font-semibold text-brand-700">Sua loja</span>
                  )}
                </div>
                <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{c.address}</p>
                <p className="mt-1 text-[13.5px] text-muted">{c.hours}</p>
                <div className="mt-auto flex flex-wrap gap-2 pt-6">
                  <Link
                    href={`/lojas/${s.slug}`}
                    className="inline-flex rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-black"
                  >
                    Ver loja
                  </Link>
                  <a
                    href={waLink(`Olá! Vim pelo site e queria falar com a ${s.name}.`, c.whatsapp)}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex rounded-full border border-line px-5 py-2.5 text-[14px] font-semibold transition hover:shadow-md"
                  >
                    WhatsApp
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
