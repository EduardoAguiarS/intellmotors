import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { Card, Flash, PageHeader, btn } from "@/components/admin/ui";
import { MoneyInput } from "@/components/admin/money-input";
import { SubmitButton } from "@/components/admin/submit-button";
import { saveGoals } from "./actions";

export const metadata = { title: "Metas do mês" };

/** Metas do mês por loja (0065): aparecem no painel com o ritmo e a previsão de fechamento. */
export default async function MetasPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const me = await requirePermission("stores", "read");
  const { ok, erro } = await searchParams;
  const scope = await getStoreScope(me.user_id);
  const supabase = await createClient();
  const [{ data: stores }, { data: goals }] = await Promise.all([
    supabase.from("stores").select("id, name, active, segment").order("sort_order"),
    supabase.from("store_goals").select("store_id, mobilidade_cents, solar_cents"),
  ]);
  const g = new Map((goals ?? []).map((x) => [x.store_id, x]));
  const list = (stores ?? []).filter((s) => s.active !== false && canSeeStore(scope, s.id));
  const writable = can(me, "stores", "write");

  return (
    <>
      <PageHeader
        title="Metas do mês"
        desc="Meta mensal de cada loja (vale para todos os meses). O painel mostra quanto já foi vendido, quanto falta por dia e a previsão de fechamento."
      />
      <Flash ok={ok} erro={erro} />
      <Card className="p-6">
        <form action={saveGoals}>
          <table className="rtable w-full text-sm">
            <thead>
              <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
                <th className="py-2 pr-3">Loja</th>
                <th className="py-2 pr-3">Mobilidade · vendas pagas</th>
                <th className="py-2 pr-3">Energia solar · valor fechado</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="border-t border-line-2">
                  <td data-main="" className="py-3 pr-3 font-medium">{s.name}</td>
                  <td data-label="Mobilidade" className="py-3 pr-3">
                    {s.segment === "solar" ? (
                      <span className="text-muted">só energia solar</span>
                    ) : (
                      <MoneyInput name={`mob_${s.id}`} defaultCents={g.get(s.id)?.mobilidade_cents ?? null} placeholder="0,00" disabled={!writable} />
                    )}
                  </td>
                  <td data-label="Energia solar" className="py-3 pr-3">
                    {s.segment === "mobilidade" ? (
                      <span className="text-muted">só mobilidade</span>
                    ) : (
                      <MoneyInput name={`sol_${s.id}`} defaultCents={g.get(s.id)?.solar_cents ?? null} placeholder="0,00" disabled={!writable} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {writable && <SubmitButton className={`${btn("primary")} mt-5`}>Salvar metas</SubmitButton>}
        </form>
      </Card>
    </>
  );
}
