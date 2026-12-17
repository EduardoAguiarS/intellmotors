import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { getDefaultWarranty, getOwner, getSettings } from "@/lib/settings";
import { OwnerPhotoInput } from "@/components/admin/owner-photo-input";
import { brl, centsToInput } from "@/lib/format";
import { interestFreeOffer, pixPrice, rulesFor } from "@/lib/payment";
import { STORE } from "@/lib/store";
import { Card, Field, Flash, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { MoneyInput } from "@/components/admin/money-input";
import { updateSettings } from "./actions";
import { Authorship, ChangeHistory } from "@/components/admin/authorship";

export const metadata = { title: "Configurações" };

export default async function ConfigPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const staff = await requirePermission("settings", "read");
  const canWrite = can(staff, "settings", "write");
  const { ok, erro } = await searchParams;
  const [s, owner, warranty] = await Promise.all([getSettings(), getOwner(), getDefaultWarranty()]);

  // prévia com dois preços de exemplo, usando as regras salvas
  const rules = rulesFor(s);
  const examples = [18900, 449000].map((price) => ({ price, offer: interestFreeOffer(price, rules), pix: pixPrice(price, rules.pixPct) }));

  return (
    <>
      <PageHeader
        title="Configurações"
        desc="Regras de pagamento e do checkout. Produtos podem ter exceções no próprio cadastro."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/config/pagamentos" className={btn("dark", "sm")}>💳 Pagamentos</Link>
            {staff.role.is_superadmin && <Link href="/admin/config/menu" className={btn("default", "sm")}>🧭 Menu do painel</Link>}
          </div>
        }
      />
      <Flash ok={ok} erro={erro} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
        <Card className="p-6">
          <form action={updateSettings}>
            <fieldset disabled={!canWrite}>
              <Section first title="Pix e parcelamento" desc="Padrão para todos os produtos. Pix e cartão online são ligados em Pagamentos.">
                <div className="grid gap-x-4 sm:grid-cols-2">
                  <Field label="Desconto no Pix (%)" hint="0 = sem desconto. Aceita decimais (ex.: 2,5).">
                    <input name="pix_discount_pct" inputMode="decimal" defaultValue={s.pix_discount_pct.toLocaleString("pt-BR")} className={inputCls} />
                  </Field>
                  <Field label="Parcela mínima (R$)" hint="Limita parcelas em produtos baratos. Ex.: R$ 189 com mínima de R$ 50 vira 3x.">
                    <MoneyInput name="min_installment" defaultCents={s.min_installment_cents} />
                  </Field>
                  <Field label="Parcelas máximas no cartão">
                    <input name="max_installments" inputMode="numeric" defaultValue={s.max_installments} className={inputCls} />
                  </Field>
                  <Field label="Sem juros até" hint="Acima disso o cliente paga os juros do gateway de pagamento.">
                    <input name="interest_free_installments" inputMode="numeric" defaultValue={s.interest_free_installments} className={inputCls} />
                  </Field>
                </div>
                <div className="mt-5">
                  <Toggle
                    name="pix_stacks_with_coupon"
                    defaultChecked={s.pix_stacks_with_coupon}
                    label="Desconto do Pix acumula com cupom"
                    hint="Ligado: aplica o cupom e depois o Pix sobre o restante. Desligado: vale só o maior dos dois."
                  />
                </div>
              </Section>

              <Section title="Checkout" desc="Prazos de reserva de estoque e de liberação de venda.">
                <div className="grid gap-x-4 sm:grid-cols-3">
                  <Field label="Reserva Pix/cartão (min)" hint="Sem pagamento nesse prazo, o estoque volta.">
                    <input name="reserve_minutes" inputMode="numeric" defaultValue={s.reserve_minutes} className={inputCls} />
                  </Field>
                  <Field label="“Combinar com vendedor” (h)">
                    <input name="seller_direct_hours" inputMode="numeric" defaultValue={s.seller_direct_hours} className={inputCls} />
                  </Field>
                  <Field label="Link de liberação (h)">
                    <input name="release_link_hours" inputMode="numeric" defaultValue={s.release_link_hours} className={inputCls} />
                  </Field>
                </div>
              </Section>

              <Section title="Garantia" desc="Vale para os produtos sem garantia própria no cadastro. Aparece na página do produto.">
                <Field label="Garantia padrão da loja" hint='Ex.: "12 meses" ou "12 meses no motor e 6 meses na bateria".'>
                  <input name="default_warranty" maxLength={200} defaultValue={warranty} className={inputCls} />
                </Field>
              </Section>

              <div id="selo" className="scroll-mt-6">
                <Section
                  title={`Selo “Escolha do ${owner.name}”`}
                  desc="Aparece nos produtos marcados como recomendação dele: no card, na página do produto e na vitrine da home."
                >
                  <OwnerPhotoInput current={owner.photoPath} name={owner.name} />
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <Field label="Nome no selo" hint="Ex.: Binho → “Escolha do Binho”.">
                      <input name="owner_name" maxLength={40} defaultValue={owner.name} className={inputCls} />
                    </Field>
                    <Field label="Instagram" hint="Só o usuário, com ou sem @. Pode colar o link do perfil.">
                      <input name="owner_instagram" defaultValue={owner.handle} className={inputCls} />
                    </Field>
                  </div>
                </Section>
              </div>

              {canWrite && <SubmitButton className={`${btn("primary")} mt-6`}>Salvar configurações</SubmitButton>}
            </fieldset>
          </form>
          {/* configurações são uma linha só: sem id, pega a única */}
          <div className="mt-6 space-y-3 border-t border-line-2 pt-4">
            <Authorship table="store_settings" />
            <ChangeHistory sources={[{ table: "store_settings", keys: null }]} />
          </div>
        </Card>

        <div className="space-y-5 xl:sticky xl:top-6">
          <Card className="p-6">
            <Section first title="Como aparece na loja" desc="Com as regras salvas agora.">
              {!s.online_pix_enabled && !s.online_card_enabled && (
                <p className="mt-3 rounded-xl bg-amber/10 px-3 py-2 text-[13px] text-[#6b4300]">
                  Pagamento online desligado: o site não mostra preço no Pix nem parcelas.{" "}
                  <Link href="/admin/config/pagamentos" className="font-semibold underline">Ver Pagamentos</Link>
                </p>
              )}
              <div className="mt-4 space-y-3">
                {examples.map((e) => (
                  <div key={e.price} className="rounded-xl border border-line-2 bg-bg/60 p-3.5 text-sm">
                    <div className="font-display text-lg font-extrabold">{brl(e.price)}</div>
                    <div className="text-[13px] font-semibold text-green">
                      {e.offer ? `${e.offer.n}x de ${brl(e.offer.each)} sem juros` : "sem parcelamento sem juros"}
                    </div>
                    {rules.pixPct > 0 && <div className="text-[13px] text-muted">ou {brl(e.pix)} no Pix</div>}
                  </div>
                ))}
              </div>
            </Section>
          </Card>
          <Card className="p-6">
            <Section first title="Loja">
              <dl className="mt-3 space-y-1.5 text-sm">
                <div><dt className="inline text-muted">WhatsApp: </dt><dd className="inline">{STORE.whatsappDisplay}</dd></div>
                <div><dt className="inline text-muted">Endereço: </dt><dd className="inline">{STORE.address}</dd></div>
                <div><dt className="inline text-muted">Horário: </dt><dd className="inline">{STORE.hours}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-muted">Dados de contato ainda ficam no código (src/lib/store.ts).</p>
            </Section>
          </Card>
        </div>
      </div>
    </>
  );
}
