import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getStaff, getUser } from "@/lib/auth";
import { brl } from "@/lib/format";
import { cheapestVariant, discountPct, effectivePrice, publicImageUrl, sortImages } from "@/lib/products";

type Row = {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  category: { name: string } | null;
  variants: { price_cents: number; promo_price_cents: number | null; stock: number; reserved: number; active: boolean | null }[];
  images: { storage_path: string; sort_order: number | null }[];
};

export default async function Home() {
  const supabase = await createClient();
  const [user, staff] = await Promise.all([getUser(), getStaff()]);

  const { data } = await supabase
    .from("products")
    .select(
      "id, name, slug, brand, category:categories(name), variants:product_variants(price_cents, promo_price_cents, stock, reserved, active), images:product_images(storage_path, sort_order)"
    )
    .eq("active", true)
    .order("created_at", { ascending: false })
    .limit(24);
  const products = ((data ?? []) as unknown as Row[]).filter((p) => p.variants.some((v) => v.active !== false));

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-ink/5 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between gap-4 px-6">
          <Link href="/" className="font-display flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-[#ffb45c] text-lg text-white">⚡</span>
            <span>Intell<span className="text-brand">Motors</span></span>
          </Link>
          <div className="flex items-center gap-2 text-sm">
            {staff && (
              <Link href="/admin" className="rounded-full bg-ink px-4 py-2 font-semibold text-white">Painel CMS</Link>
            )}
            {user ? (
              <form action="/auth/sair" method="post">
                <button className="rounded-full px-4 py-2 font-medium text-ink-2 hover:bg-line-2">Sair</button>
              </form>
            ) : (
              <Link href="/entrar" className="rounded-full px-4 py-2 font-medium text-ink-2 hover:bg-line-2">👤 Entrar</Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] px-6 pb-20">
        <div className="mb-5 mt-12 flex items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight">Produtos</h1>
            <p className="mt-1 text-muted">Catálogo ao vivo, direto do banco.</p>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="rounded-3xl border border-line bg-white px-6 py-16 text-center">
            <div className="text-4xl">🛴</div>
            <p className="mt-3 font-semibold">Nenhum produto à venda ainda.</p>
            {staff && (
              <Link href="/admin/produtos/novo" className="mt-4 inline-block rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white">
                Cadastrar no painel
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-[18px] [grid-template-columns:repeat(auto-fill,minmax(215px,1fr))]">
            {products.map((p) => {
              const cover = sortImages(p.images)[0];
              const v = cheapestVariant(p.variants)!;
              const price = effectivePrice(v);
              const soldOut = p.variants.every((x) => x.active === false || x.stock - x.reserved <= 0);
              const off = discountPct(v);
              return (
                <div
                  key={p.id}
                  className="group relative flex flex-col gap-2 rounded-[22px] border border-line bg-white p-3.5 transition duration-300 hover:-translate-y-1 hover:border-transparent hover:shadow-[0_30px_60px_-20px_rgba(15,17,21,.18)]"
                >
                  {soldOut ? (
                    <span className="absolute left-5 top-5 z-10 rounded-full bg-red/10 px-2.5 py-0.5 text-xs font-semibold text-red">Esgotado</span>
                  ) : off > 0 ? (
                    <span className="absolute left-5 top-5 z-10 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">{off}% OFF</span>
                  ) : null}
                  <div className={`flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#f6f7f9] to-[#eceef2] text-6xl ${soldOut ? "opacity-50" : ""}`}>
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={publicImageUrl(cover.storage_path)} alt={p.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                    ) : "🛴"}
                  </div>
                  <div className="text-[12.5px] text-muted">{[p.brand, p.category?.name].filter(Boolean).join(" · ")}</div>
                  <div className="min-h-[40px] text-[14.5px] font-semibold leading-snug">{p.name}</div>
                  <span className="text-[13px] text-muted line-through">{v.promo_price_cents ? brl(v.price_cents) : "\u00a0"}</span>
                  <div className="font-display text-[21px] font-extrabold tracking-tight">{brl(price)}</div>
                  <div className="text-[13px] font-semibold text-green">
                    {price >= 100000 ? `12x de ${brl(Math.round(price / 12))} sem juros` : `ou ${brl(Math.round(price * 0.95))} no Pix`}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
