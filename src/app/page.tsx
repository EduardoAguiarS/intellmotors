import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/auth";

export default async function Home() {
  const supabase = await createClient();
  const user = await getUser();
  const { data: categories } = await supabase
    .from("categories")
    .select("id, name, slug")
    .eq("active", true)
    .order("sort_order");

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <p className="text-sm font-semibold text-brand-700">Fase 1 · Fundação</p>
      <h1 className="font-display mt-2 text-4xl font-extrabold tracking-tight">Intell Motors</h1>
      <p className="mt-3 text-muted">
        Supabase conectado. {user ? `Logado como ${user.email}.` : "Você não está logado."}
      </p>

      <div className="mt-8 flex gap-3">
        {user ? (
          <>
            <Link href="/admin" className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white">Painel CMS</Link>
            <form action="/auth/sair" method="post">
              <button className="rounded-full border border-line bg-white px-5 py-2.5 text-sm font-semibold">Sair</button>
            </form>
          </>
        ) : (
          <Link href="/entrar" className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white">Entrar</Link>
        )}
      </div>

      <h2 className="font-display mt-12 text-xl font-bold">Categorias (do banco)</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {categories?.map((c) => (
          <li key={c.id} className="rounded-2xl border border-line bg-white px-4 py-3 text-sm font-medium">{c.name}</li>
        ))}
      </ul>
    </main>
  );
}
