import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/auth";
import { CONNECTION_TEXT, GATEWAYS, gatewayName } from "@/lib/payment-gateway";
import { fetchGatewayStatus, hasPublicKey, isProduction } from "@/lib/payment-status";
import { createClient } from "@/lib/supabase/server";
import { Card, Chip, Field, Flash, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { Authorship, ChangeHistory } from "@/components/admin/authorship";
import { savePayments } from "./actions";

export const metadata = { title: "Pagamentos" };

/** Configurações → Pagamentos (0080): qual gateway, Pix e cartão online ligados ou não, e a conexão. */
export default async function PagamentosPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const staff = await requirePermission("settings", "read");
  // ligar ou trocar o pagamento online mexe no dinheiro da loja: só o Superadmin (os outros veem a situação)
  const canWrite = staff.role.is_superadmin;
  const { ok, erro } = await searchParams;

  const supabase = await createClient();
  const { data: s } = await supabase
    .from("store_settings")
    .select("payment_gateway, online_pix_enabled, online_card_enabled")
    .eq("id", 1)
    .maybeSingle();
  const gateway = s?.payment_gateway ?? "mercadopago";
  const anyOnline = !!(s?.online_pix_enabled || s?.online_card_enabled);

  return (
    <>
      <PageHeader
        title="Pagamentos"
        desc="Como o cliente paga no site. Sem pagamento online, o pedido é feito no site e o pagamento é combinado com o vendedor."
        actions={<Link href="/admin/config" className={btn("ghost", "sm")}>← Configurações</Link>}
      />
      <Flash ok={ok} erro={erro} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
        <Card className="p-6">
          <form action={savePayments}>
            <fieldset disabled={!canWrite}>
              <Section first title="No site agora">
                <div className="mt-2 flex flex-wrap gap-2">
                  <Chip tone={s?.online_pix_enabled ? "ok" : "neutral"}>Pix online: {s?.online_pix_enabled ? "ligado" : "desligado"}</Chip>
                  <Chip tone={s?.online_card_enabled ? "ok" : "neutral"}>Cartão online: {s?.online_card_enabled ? "ligado" : "desligado"}</Chip>
                  <Chip tone="ok">Combinar com o vendedor: sempre ligado</Chip>
                </div>
              </Section>

              <Section title="Empresa de pagamento (gateway)" desc="Quem recebe o Pix e o cartão do site e repassa para a conta da loja.">
                <Field label="Gateway" hint="Para trocar de empresa, as chaves da nova precisam estar configuradas (ver o quadro Conexão).">
                  <select name="payment_gateway" defaultValue={gateway} className={`${inputCls} w-full sm:max-w-xs`}>
                    {GATEWAYS.map((g) => (
                      <option key={g.id} value={g.id} disabled={!g.available}>
                        {g.name}{g.available ? "" : " (em breve)"}
                      </option>
                    ))}
                  </select>
                </Field>
              </Section>

              <Section title="Formas de pagamento online" desc="Desligada, a forma some do checkout, e o site deixa de mostrar o preço no Pix ou as parcelas.">
                <div className="space-y-4">
                  <Toggle
                    name="online_pix_enabled"
                    defaultChecked={!!s?.online_pix_enabled}
                    label="Pix online"
                    hint="QR Code na hora, com o desconto do Pix definido em Configurações."
                  />
                  <Toggle
                    name="online_card_enabled"
                    defaultChecked={!!s?.online_card_enabled}
                    label="Cartão de crédito online"
                    hint="Parcelado conforme as regras de Configurações."
                  />
                </div>
                <p className="mt-4 rounded-xl bg-bg px-3.5 py-2.5 text-[13px] text-ink-2">
                  Para ligar, o sistema testa a conexão antes. Se faltar alguma chave, ele avisa e não liga. Pedidos já feitos
                  com Pix ou cartão continuam podendo ser pagos até o prazo da reserva.
                </p>
              </Section>

              {canWrite && <SubmitButton className={`${btn("primary")} mt-6 w-full sm:w-auto`}>Salvar pagamentos</SubmitButton>}
            </fieldset>
          </form>
          <div className="mt-6 space-y-3 border-t border-line-2 pt-4">
            <Authorship table="store_settings" />
            <ChangeHistory sources={[{ table: "store_settings", keys: null }]} />
          </div>
        </Card>

        <div className="space-y-5 xl:sticky xl:top-6">
          <Card className="p-6">
            <Suspense fallback={<p className="text-sm text-muted">Testando a conexão com {gatewayName(gateway)}…</p>}>
              <ConnectionCard gateway={gateway} anyOnline={anyOnline} canTest={canWrite} />
            </Suspense>
          </Card>
        </div>
      </div>
    </>
  );
}

const Mark = ({ on }: { on: boolean }) => (
  <span aria-hidden className={`inline-block w-5 shrink-0 ${on ? "text-green" : "text-red"}`}>{on ? "✓" : "✗"}</span>
);

/** Situação da conexão (consulta a Edge Function a cada abertura da página). */
async function ConnectionCard({ gateway, anyOnline, canTest }: { gateway: string; anyOnline: boolean; canTest: boolean }) {
  const g = GATEWAYS.find((x) => x.id === gateway);
  if (!canTest) {
    return (
      <Section first title="Conexão">
        <p className="mt-2 text-sm text-muted">Só o Superadmin vê a situação das chaves e altera os pagamentos.</p>
      </Section>
    );
  }
  const st = await fetchGatewayStatus(gateway);
  const present: Record<string, boolean> = st
    ? {
        MP_ACCESS_TOKEN: st.token,
        MP_WEBHOOK_SECRET: st.webhook,
        MP_RECONCILE_SECRET: st.reconcile,
        NEXT_PUBLIC_MP_PUBLIC_KEY: hasPublicKey(),
      }
    : { NEXT_PUBLIC_MP_PUBLIC_KEY: hasPublicKey() };

  return (
    <Section first title={`Conexão com ${gatewayName(gateway)}`}>
      <div className="mt-3">
        {!st ? (
          <Chip tone="bad">A verificação não respondeu</Chip>
        ) : (
          <Chip tone={st.connection === "ok" ? "ok" : "bad"}>{CONNECTION_TEXT[st.connection]}</Chip>
        )}
        {st?.account && <p className="mt-2 text-sm">Conta: <b>{st.account}</b></p>}
        {st?.test_mode && (
          <p className={`mt-2 rounded-xl px-3 py-2 text-[13px] ${isProduction() ? "bg-red/10 text-red" : "bg-amber/10 text-[#6b4300]"}`}>
            Modo de teste ligado: os pagamentos são de mentira.{isProduction() ? " Desligue antes de ligar o pagamento online." : ""}
          </p>
        )}
        {!st && (
          <p className="mt-2 text-[13px] text-muted">
            A função de verificação (pagamento-status) não está publicada ou está fora do ar. Veja docs/GO-LIVE.md.
          </p>
        )}
      </div>

      {g && g.secrets.length > 0 && (
        <div className="mt-5">
          <p className="text-[13px] font-semibold">Chaves (ficam nos segredos, nunca nesta tela)</p>
          <ul className="mt-2 space-y-1.5 text-[13px]">
            {g.secrets.map((k) => (
              <li key={k.name} className="flex gap-1">
                {k.name in present ? <Mark on={present[k.name]} /> : <span className="inline-block w-5 shrink-0 text-muted">?</span>}
                <span>
                  {k.what} <span className="text-muted">· {k.where}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Link href="/admin/config/pagamentos" className={`${btn("ghost", "sm")} mt-5 w-full sm:w-auto`}>Testar de novo</Link>
      {!anyOnline && (
        <p className="mt-3 text-[12px] text-muted">Pagamento online desligado: o site está aceitando só “combinar com o vendedor”.</p>
      )}
    </Section>
  );
}
