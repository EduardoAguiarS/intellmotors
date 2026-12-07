import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { bpToPct } from "@/lib/commission";
import { Card, Field, Flash, PageHeader, Section, btn, inputCls } from "@/components/admin/ui";
import { MoneyInput } from "@/components/admin/money-input";
import { SubmitButton } from "@/components/admin/submit-button";
import { saveCompensation } from "../actions";

export const metadata = { title: "Metas e comissão" };

/** Salário, comissão, mínimo e meta de uma pessoa (0069). Só o gestor. */
export default async function CompensacaoPage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ erro?: string }> }) {
  const me = await getStaff();
  if (!me) redirect("/admin/entrar");
  if (!can(me, "staff", "team") || !can(me, "staff", "write")) redirect("/admin/desempenho");
  const { id } = await params;
  const { erro } = await searchParams;
  const db = createServiceClient();
  const [{ data: person }, { data: c }] = await Promise.all([
    db.from("staff_users").select("display_name").eq("user_id", id).maybeSingle(),
    db.from("staff_compensation").select("*").eq("user_id", id).maybeSingle(),
  ]);
  if (!person) notFound();
  const same = !c || c.commission_mob_bp === c.commission_sol_bp;

  return (
    <>
      <PageHeader
        title={`Metas e comissão · ${person.display_name || "Sem nome"}`}
        desc="Vale para todos os meses até ser mudado. Só a própria pessoa e o gestor veem estes valores."
        actions={<Link href="/admin/desempenho" className={btn("ghost", "sm")}>← Desempenho</Link>}
      />
      <Flash erro={erro} />
      <Card className="max-w-[640px] p-5 sm:p-7">
        <form action={saveCompensation.bind(null, id)}>
          <Section first title="Salário">
            <Field label="Salário fixo (R$)" hint="Opcional.">
              <MoneyInput name="salary" defaultCents={c?.salary_cents ?? null} placeholder="0,00" />
            </Field>
          </Section>
          <Section title="Comissão" desc="Sobre as vendas da pessoa: Mobilidade sem o frete; Solar pelo valor fechado.">
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Field label="Mobilidade (%)">
                <input name="pct_mob" inputMode="decimal" placeholder="Ex.: 2,5" defaultValue={c ? bpToPct(c.commission_mob_bp) : ""} className={inputCls} />
              </Field>
              <Field label="Energia solar (%)">
                <input name="pct_sol" inputMode="decimal" placeholder="Ex.: 1,5" defaultValue={c ? bpToPct(c.commission_sol_bp) : ""} className={inputCls} />
              </Field>
            </div>
            <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" name="same_pct" defaultChecked={same} className="h-4 w-4" />
              Mesmo % nas duas áreas (vale o de Mobilidade)
            </label>
          </Section>
          <Section title="Mínimo para ter comissão" desc="A comissão só libera depois de bater o mínimo do mês.">
            <Field label="Contar o mínimo por">
              <select name="min_kind" defaultValue={c?.min_kind ?? "none"} className={inputCls}>
                <option value="none">Sem mínimo</option>
                <option value="count">Número de vendas</option>
                <option value="value">Valor vendido (R$)</option>
              </select>
            </Field>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Field label="Mínimo de vendas" hint="Quando contar por número de vendas.">
                <input name="min_count" type="number" min={1} step={1} defaultValue={c?.min_kind === "count" ? c.min_value : ""} className={inputCls} />
              </Field>
              <Field label="Mínimo em valor (R$)" hint="Quando contar por valor vendido.">
                <MoneyInput name="min_cents" defaultCents={c?.min_kind === "value" ? c.min_value : null} placeholder="0,00" />
              </Field>
            </div>
          </Section>
          <Section title="Meta do mês" desc="Aparece no Desempenho da pessoa, com o ritmo e a previsão de fechamento.">
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Field label="Mobilidade (R$)">
                <MoneyInput name="goal_mob" defaultCents={c?.goal_mob_cents ?? null} placeholder="0,00" />
              </Field>
              <Field label="Energia solar (R$)">
                <MoneyInput name="goal_sol" defaultCents={c?.goal_sol_cents ?? null} placeholder="0,00" />
              </Field>
            </div>
          </Section>
          <SubmitButton className={`${btn("primary")} mt-6`}>Salvar</SubmitButton>
        </form>
      </Card>
    </>
  );
}
