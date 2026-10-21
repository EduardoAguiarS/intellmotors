import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CARD_SELECT, getCategories, toCards } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { CATEGORY_EMOJI, waLink } from "@/lib/store";
import { ProductGrid } from "@/components/store/product-card";

export default async function Home() {
  const supabase = await createClient();
  const [{ data: featuredRows }, { data: latestRows }, categories, settings] = await Promise.all([
    supabase
      .from("featured_products")
      .select(`sort_order, product:products!inner(${CARD_SELECT})`)
      .eq("product.active", true)
      .order("sort_order")
      .limit(8),
    supabase.from("products").select(CARD_SELECT).eq("active", true).order("created_at", { ascending: false }).limit(8),
    getCategories(),
    getSettings(),
  ]);

  const featured = toCards((featuredRows ?? []).map((r) => (r as unknown as { product: unknown }).product), settings);
  const latest = toCards(latestRows, settings);
  const pix = settings.pix_discount_pct;
  const parcelas = settings.interest_free_installments;
  const payLine = [
    parcelas >= 2 ? `Até ${parcelas}x sem juros` : null,
    pix > 0 ? `${pix.toLocaleString("pt-BR")}% off no Pix` : null,
  ].filter(Boolean);
  const hero = featured.find((p) => p.cover) ?? latest.find((p) => p.cover);

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      {/* hero (banners do CMS entram na fase 3) */}
      <section className="relative isolate mt-6 grid min-h-[400px] items-center gap-6 overflow-hidden rounded-[28px] bg-ink p-8 text-white md:grid-cols-[1.05fr_1fr] md:p-16">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(800px_500px_at_85%_40%,rgba(247,147,30,.55),transparent_60%),radial-gradient(500px_400px_at_10%_100%,rgba(124,92,255,.25),transparent_60%)]" />
        <div>
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[12.5px] font-semibold backdrop-blur">
            <b className="h-[7px] w-[7px] rounded-full bg-brand" /> Mobilidade elétrica em Presidente Venceslau
          </span>
          <h1 className="font-display max-w-[560px] text-[clamp(30px,4.6vw,52px)] font-extrabold leading-[1.1] tracking-tight">
            Sua cidade, sem trânsito e sem gasolina.
          </h1>
          <p className="mt-4 max-w-[460px] text-base text-[#b9bec9]">
            Patinetes, motos e triciclos elétricos com entrega por equipe própria.{payLine.length > 0 && ` ${payLine.join(" ou ")}.`}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/catalogo" className="rounded-full bg-brand px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(247,147,30,.7)] hover:bg-brand-600">
              Ver produtos
            </Link>
            <a
              href={waLink("Olá! Quero tirar uma dúvida sobre os produtos.")}
              target="_blank"
              rel="noopener"
              className="rounded-full border border-white/20 bg-white/10 px-6 py-3.5 text-[15px] font-semibold text-white hover:bg-white/15"
            >
              Falar no WhatsApp
            </a>
          </div>
        </div>
        <div className="hidden h-full min-h-[260px] items-center justify-center md:flex">
          {hero?.cover ? (
            <Link href={`/produto/${hero.slug}`} className="block w-full max-w-[380px] overflow-hidden rounded-3xl bg-white/95 p-4 shadow-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hero.cover} alt={hero.name} className="aspect-square w-full object-contain" />
            </Link>
          ) : (
            <span className="text-[150px] drop-shadow-[0_30px_40px_rgba(0,0,0,.5)]">🛴</span>
          )}
        </div>
      </section>

      {/* vantagens */}
      <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["🚚", "Entrega com equipe própria", "Consulte seu CEP"],
          ["💳", parcelas >= 2 ? `Até ${parcelas}x sem juros` : "Cartão de crédito", pix > 0 ? `Pix com ${pix.toLocaleString("pt-BR")}% de desconto` : "Pix com aprovação na hora"],
          ["🛠️", "Assistência na loja", "Garantia de 12 meses"],
          ["💬", "Atendimento humano", "Tire dúvidas no WhatsApp"],
        ].map(([icon, title, sub]) => (
          <div key={title} className="flex items-center gap-3.5 rounded-[18px] border border-line bg-white px-[18px] py-4">
            <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xl">{icon}</span>
            <span>
              <b className="block text-sm">{title}</b>
              <span className="text-[12.5px] text-muted">{sub}</span>
            </span>
          </div>
        ))}
      </div>

      {featured.length > 0 && (
        <>
          <SectionTitle title="Ofertas da semana" sub="Selecionadas pela equipe." href="/catalogo?ofertas=1" />
          <ProductGrid products={featured} />
        </>
      )}

      <SectionTitle title="Explore por categoria" />
      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
        {categories.map((c) => (
          <Link
            key={c.id}
            href={`/catalogo?categoria=${c.slug}`}
            className="group flex items-center gap-3.5 rounded-[20px] border border-line bg-white px-[18px] py-[22px] text-[14.5px] font-semibold transition hover:-translate-y-0.5 hover:border-transparent hover:shadow-[0_30px_60px_-20px_rgba(15,17,21,.18)]"
          >
            <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-bg text-[28px] transition group-hover:bg-brand-50">
              {CATEGORY_EMOJI[c.slug] ?? "⚡"}
            </span>
            {c.name}
          </Link>
        ))}
      </div>

      {latest.length > 0 && (
        <>
          <SectionTitle title="Novidades" href="/catalogo?ordem=novos" />
          <ProductGrid products={latest} />
        </>
      )}

      {featured.length === 0 && latest.length === 0 && (
        <div className="mt-14 rounded-3xl border border-line bg-white px-6 py-16 text-center">
          <div className="text-4xl">🛴</div>
          <p className="mt-3 font-semibold">Nenhum produto à venda ainda.</p>
        </div>
      )}
    </div>
  );
}

function SectionTitle({ title, sub, href }: { title: string; sub?: string; href?: string }) {
  return (
    <div className="mb-5 mt-14 flex items-end justify-between gap-3">
      <div>
        <h2 className="font-display text-[clamp(22px,2.6vw,30px)] font-bold tracking-tight">{title}</h2>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {href && (
        <Link href={href} className="text-sm font-semibold hover:text-brand-700">
          Ver todos →
        </Link>
      )}
    </div>
  );
}
