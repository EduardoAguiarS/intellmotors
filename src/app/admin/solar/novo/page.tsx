import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { getStoreScope, shortStoreName } from "@/lib/admin-store";
import { SOLAR_CUSTOMER_TYPES } from "@/lib/solar";
import { Card, Field, Flash, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { createSolarQuoteByStaff } from "../actions";
import { sellersOf } from "@/lib/sellers";

export const metadata = { title: "Novo orçamento de energia solar" };

export default async function NovoSolarPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const me = await requirePermission("solar", "write");
  const { erro } = await searchParams;
  // responsável (0066): já vem quem cadastra
  const ownerScope = await getStoreScope(me.user_id);
  const owners = await sellersOf(ownerScope.current?.id ?? ownerScope.stores[0]?.id ?? "");
  const scope = await getStoreScope(me.user_id);
  const stores = scope.stores.filter((s) => s.active);

  return (
    <>
      <PageHeader
        title="Novo orçamento de energia solar"
        desc="Para o cliente que chegou direto pelo WhatsApp ou na loja: assim todo lead fica registrado, feche ou não."
        actions={<Link href="/admin/solar" className={btn("ghost", "sm")}>← Voltar</Link>}
      />
      <Flash erro={erro} />
      <Card className="max-w-[760px] p-5 sm:p-7">
        <form action={createSolarQuoteByStaff}>
          {stores.length > 1 && (
            <Field label="Loja" required>
              <select name="store_id" defaultValue={scope.current?.id ?? stores[0]?.id} className={inputCls}>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>{shortStoreName(s.name)}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Responsável" required hint="Já vem você. Troque para cadastrar o pedido de um colega.">
            <select name="handled_by" defaultValue={me.user_id} className={inputCls}>
              {owners.map((s) => (
                <option key={s.user_id} value={s.user_id}>{s.name}{s.user_id === me.user_id ? " (você)" : ""}</option>
              ))}
            </select>
          </Field>
          <Field label="Tipo de imóvel" required>
            <select name="customer_type" required defaultValue="" className={inputCls}>
              <option value="" disabled>Escolha…</option>
              {SOLAR_CUSTOMER_TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.icon} {t.label}</option>
              ))}
            </select>
          </Field>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Nome do cliente" required><input name="name" required maxLength={120} className={inputCls} /></Field>
            <Field label="WhatsApp do cliente" required><input name="whatsapp" required inputMode="tel" placeholder="(18) 99999-9999" className={inputCls} /></Field>
            <Field label="Cidade da instalação" required><input name="city" required maxLength={80} className={inputCls} /></Field>
            <Field label="UF"><input name="state" maxLength={2} placeholder="SP" className={`${inputCls} uppercase`} /></Field>
          </div>
          <Field label="Endereço da instalação"><input name="address" maxLength={300} className={inputCls} /></Field>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Valor médio da conta (R$)"><input name="bill_value" inputMode="decimal" placeholder="Ex.: 450" className={inputCls} /></Field>
            <Field label="Consumo por mês (kWh)"><input name="bill_kwh" inputMode="numeric" placeholder="Ex.: 350" className={inputCls} /></Field>
          </div>
          <Field label="Conta de luz (foto ou PDF, até 5 MB)" hint="Opcional. Fica no arquivo privado; só a equipe vê.">
            <input type="file" name="bill" accept="image/jpeg,image/png,image/webp,application/pdf" className="block w-full text-[14px]" />
          </Field>
          <Field label="Observações" hint="O que o cliente contou: objetivo, telhado, aparelhos, melhor horário…">
            <textarea name="message" rows={4} maxLength={2000} className={inputCls} />
          </Field>
          <button className={`${btn("dark")} mt-5`}>Cadastrar pedido</button>
        </form>
      </Card>
    </>
  );
}
