import { createClient } from "@/lib/supabase/server";
import { getStaff } from "@/lib/auth";

export default async function AdminDashboard() {
  const staff = await getStaff();
  const supabase = await createClient();

  const [{ count: products }, { count: pendingReleases }, { count: openTickets }, { count: awaiting }] =
    await Promise.all([
      supabase.from("products").select("*", { count: "exact", head: true }).eq("active", true),
      supabase.from("sale_release_requests").select("*", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("support_tickets").select("*", { count: "exact", head: true }).eq("status", "open"),
      supabase.from("orders").select("*", { count: "exact", head: true }).eq("status", "awaiting_payment"),
    ]);

  const kpis = [
    { l: "Produtos ativos", n: products ?? 0 },
    { l: "Aguardando pagamento", n: awaiting ?? 0 },
    { l: "Liberações pendentes", n: pendingReleases ?? 0 },
    { l: "Chamados abertos", n: openTickets ?? 0 },
  ];

  return (
    <>
      <h1 className="font-display text-2xl font-bold">Olá, {staff?.display_name ?? "operador"}</h1>
      <p className="mt-1 text-sm text-muted">Fase 1 · os números abaixo vêm direto do banco, filtrados pela RLS do seu cargo.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.l} className="rounded-2xl border border-line bg-white p-5">
            <div className="text-sm font-medium text-muted">{k.l}</div>
            <div className="font-display mt-1 text-3xl font-extrabold">{k.n}</div>
          </div>
        ))}
      </div>
    </>
  );
}
