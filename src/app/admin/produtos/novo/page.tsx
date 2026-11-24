import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Flash, PageHeader, Section, btn } from "@/components/admin/ui";
import { PaymentFields, ProductInfoFields, ShippingFields, VariantFields, VisibilityFields } from "@/components/admin/product-fields";
import { getSettings } from "@/lib/settings";
import { SubmitButton } from "@/components/admin/submit-button";
import { createProduct } from "../actions";
import { BinhoFields } from "@/components/admin/binho-fields";
import { getAdminAreaCookie } from "@/lib/admin-area-server";

export const metadata = { title: "Novo produto" };

export default async function NovoProdutoPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  await requirePermission("products", "write");
  const { erro } = await searchParams;
  const supabase = await createClient();
  const [{ data: categories }, settings] = await Promise.all([
    supabase.from("categories").select("id, name, area, site_visible").eq("active", true).order("sort_order"),
    getSettings(),
  ]);
  // categorias da área do painel: Solar = energia solar (kits e peças); Mobilidade = mobilidade; Geral = todas
  const area = await getAdminAreaCookie();
  const formCats = (categories ?? []).filter((c) => !area || area === "geral" || c.area === area);

  return (
    <>
      <PageHeader
        title="Novo produto"
        desc="Preencha o básico e o preço. Fotos e outras variações você adiciona na próxima tela."
        actions={<Link href="/admin/produtos" className={btn("default", "sm")}>← Voltar</Link>}
      />
      <Flash erro={erro} />

      <form action={createProduct} className="grid items-start gap-5 xl:grid-cols-[1fr_400px]">
        <Card className="p-6">
          <ProductInfoFields categories={formCats} />
          <PaymentFields settings={settings} />
          <ShippingFields />
          <BinhoFields />
        </Card>

        <div className="space-y-5 xl:sticky xl:top-6">
          <Card className="p-6">
            <Section first title="Preço e estoque" desc="Esta é a primeira variação. Tem cores? Comece pela principal (ex.: Preto).">
              <VariantFields />
            </Section>
          </Card>
          <Card className="p-6">
            <Section first title="Visibilidade">
              <div className="mt-4"><VisibilityFields /></div>
            </Section>
          </Card>
          <SubmitButton className={`${btn("primary", "lg")} w-full`} pendingText="Criando…">Criar produto</SubmitButton>
        </div>
      </form>
    </>
  );
}
