import { SPECS, type Specs } from "@/lib/products";
import type { ProductPaymentOverrides, StoreSettings } from "@/lib/payment";
import { Field, Section, Toggle, inputCls } from "./ui";
import { MoneyInput } from "./money-input";
import { SpecsFields } from "./specs-fields";

type Category = { id: string; name: string; area?: string | null };
type ProductLike = {
  name: string;
  slug: string;
  brand: string | null;
  description: string | null;
  specs: unknown;
  category_id: string | null;
  warranty?: string | null;
};

export function ProductInfoFields({ product, categories }: { product?: ProductLike; categories: Category[] }) {
  const specs = (product?.specs ?? {}) as Specs;
  return (
    <>
      <Section first title="Informações básicas">
        <Field label="Nome" required hint="Tipo + marca + modelo + potência: é assim que o cliente busca.">
          <input name="name" required defaultValue={product?.name} placeholder="Patinete Elétrico Kugoo G2 Pro 800W" className={inputCls} />
        </Field>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label="Categoria" required>
            <select name="category_id" required defaultValue={product?.category_id ?? ""} className={inputCls}>
              <option value="" disabled>Escolha…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Marca">
            <input name="brand" defaultValue={product?.brand ?? ""} placeholder="Kugoo" className={inputCls} />
          </Field>
        </div>
        <Field label="Descrição" hint="Escreva para leigos: autonomia em km, velocidade, para quem é indicado.">
          <textarea
            name="description"
            rows={5}
            defaultValue={product?.description ?? ""}
            placeholder="Motor de 800 W, bateria 48V 15Ah, freios a disco nas duas rodas…"
            className={inputCls}
          />
        </Field>
        <Field label="Endereço na loja" hint="Deixe em branco para gerar a partir do nome.">
          <div className="flex items-center rounded-xl border border-line bg-white pl-3.5 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
            <span className="text-sm text-muted">/produto/</span>
            <input
              name="slug"
              defaultValue={product?.slug ?? ""}
              placeholder="gerado-automaticamente"
              className="w-full rounded-xl bg-transparent py-2.5 pl-0.5 pr-3.5 text-sm outline-none"
            />
          </div>
        </Field>
      </Section>

      <Section title="Especificações" desc="Aparecem na página do produto. Os campos mudam com a categoria: veículo elétrico ou kit de energia solar.">
        <SpecsFields categories={categories} categoryId={product?.category_id ?? null} specs={specs} />
      </Section>

      <Section title="Garantia" desc="Deixe em branco para usar a garantia padrão da loja (Configurações).">
        <Field label="Garantia deste produto" hint='Ex.: "12 meses no motor e na controladora, 6 meses na bateria".'>
          <input name="warranty" maxLength={200} defaultValue={product?.warranty ?? ""} placeholder="Padrão da loja" className={inputCls} />
        </Field>
      </Section>
    </>
  );
}

/** Exceções de pagamento do produto. Vazio = padrão da loja (mostrado no placeholder). */
export function PaymentFields({ product, settings }: { product?: ProductPaymentOverrides; settings: StoreSettings }) {
  const pct = (n: number) => n.toLocaleString("pt-BR");
  return (
    <Section
      title="Pagamento"
      desc="Deixe em branco para usar o padrão da loja (Configurações). Preencha só se este produto tiver regra diferente."
    >
      <div className="grid gap-x-4 sm:grid-cols-3">
        <Field label="Desconto no Pix (%)">
          <input
            name="pix_discount_pct"
            inputMode="decimal"
            defaultValue={product?.pix_discount_pct != null ? pct(Number(product.pix_discount_pct)) : ""}
            placeholder={`padrão: ${pct(settings.pix_discount_pct)}`}
            className={inputCls}
          />
        </Field>
        <Field label="Parcelas máx.">
          <input
            name="max_installments"
            inputMode="numeric"
            defaultValue={product?.max_installments ?? ""}
            placeholder={`padrão: ${settings.max_installments}`}
            className={inputCls}
          />
        </Field>
        <Field label="Sem juros até">
          <input
            name="interest_free_installments"
            inputMode="numeric"
            defaultValue={product?.interest_free_installments ?? ""}
            placeholder={`padrão: ${settings.interest_free_installments}`}
            className={inputCls}
          />
        </Field>
      </div>
      <span className="mt-2 flex gap-1.5 text-xs text-muted">
        <span>💡</span>
        <span>Ex.: motos com margem menor podem ter Pix 3% e sem juros até 6x. Use 0 no Pix para não dar desconto.</span>
      </span>
    </Section>
  );
}

/** Regras de entrega do produto. */
export function ShippingFields({ freeShipping = false, extraCents = 0 }: { freeShipping?: boolean; extraCents?: number }) {
  return (
    <Section title="Entrega" desc="A taxa base vem da área atendida do cliente. Aqui ficam só as regras deste produto.">
      <div className="mt-4">
        <Toggle
          name="free_shipping"
          defaultChecked={freeShipping}
          label="Frete grátis"
          hint="Pedido com este produto sai com entrega grátis (a equipe faz uma viagem só). Mostra o selo na loja."
        />
      </div>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Acréscimo de entrega por unidade" hint="Para itens volumosos. Ex.: moto + R$ 50. Somado à taxa da área; ignorado se o frete sair grátis.">
          <MoneyInput name="shipping_extra" defaultCents={extraCents || null} placeholder="0,00" />
        </Field>
      </div>
    </Section>
  );
}

export function VisibilityFields({ active = true, featured = false, quoteOnly = false }: { active?: boolean; featured?: boolean; quoteOnly?: boolean }) {
  return (
    <div className="space-y-4">
      <Toggle name="active" defaultChecked={active} label="Ativo na loja" hint="Inativo some da loja, mas mantém o histórico de pedidos." />
      <Toggle name="featured" defaultChecked={featured} label="Destaque na home" hint="Aparece em “Ofertas da semana”." />
      <Toggle name="quote_only" defaultChecked={quoteOnly} label="Só orçamento" hint="Sem sacola: o botão vira “Pedir orçamento” e a venda fecha pelo WhatsApp (kits solares)." />
    </div>
  );
}

/**
 * Campos de uma variação nova (no cadastro do produto ou em "+ Nova variação").
 * `base`: valores da variação padrão, para já vir preenchido (geralmente as cores têm o mesmo preço).
 */
export function VariantFields({
  defaultName = "Padrão", base,
}: { defaultName?: string; base?: { priceCents: number; promoCents: number | null; minStock: number | null; skuPrefix?: string } }) {
  return (
    <div className="grid gap-x-4 sm:grid-cols-2">
      <Field label="Variação" hint='Cor, voltagem… Use "Padrão" se o produto não tiver.'>
        <input name="variant_name" defaultValue={defaultName} placeholder="Preto" className={inputCls} />
      </Field>
      <Field label="SKU" hint={base?.skuPrefix ? `Sugestão: ${base.skuPrefix}-COR` : "Código interno, opcional."}>
        <input name="sku" defaultValue={base?.skuPrefix ? `${base.skuPrefix}-` : ""} placeholder="KG-G2P-PR" className={`${inputCls} uppercase`} />
      </Field>
      <Field
        label="Preço de tabela"
        hint={base ? "Veio da variação padrão. Mude se esta for diferente." : "Ainda não sabe? Deixe em branco: o produto fica fora do site até ter preço."}
      >
        <MoneyInput name="price" defaultCents={base?.priceCents || null} placeholder="a definir" />
      </Field>
      <Field label="Preço promocional" hint='Se preencher, aparece "% OFF" e o de tabela riscado.'>
        <MoneyInput name="promo_price" defaultCents={base?.promoCents} placeholder="4.490,00" />
      </Field>
      <Field label="Estoque inicial" hint="Quantas unidades você tem agora. Pode deixar 0 e lançar depois.">
        <input name="initial_stock" inputMode="numeric" defaultValue="0" className={inputCls} />
      </Field>
      <Field label="Valor pago / un." hint="Custo de compra com frete e impostos. Opcional: vira o custo médio do estoque.">
        <MoneyInput name="initial_cost" placeholder="0,00" />
      </Field>
      <Field label="Estoque mínimo" hint="Abaixo disso o painel avisa para repor.">
        <input name="min_stock" inputMode="numeric" defaultValue={base?.minStock ?? 1} className={inputCls} />
      </Field>
    </div>
  );
}
