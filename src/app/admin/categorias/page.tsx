import { getAdminAreaCookie } from "@/lib/admin-area-server";
import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Chip, Field, Flash, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { deleteCategory, moveCategory, saveCategory } from "./actions";

export const metadata = { title: "Categorias" };

type Cat = { id: string; name: string; slug: string; icon: string | null; description: string | null; sort_order: number | null; active: boolean | null; area: string };

export default async function CategoriasPage({ searchParams }: { searchParams: Promise<{ editar?: string; ok?: string; erro?: string }> }) {
  const staff = await requirePermission("products", "read");
  const canWrite = can(staff, "products", "write");
  const { editar, ok, erro } = await searchParams;
  const supabase = await createClient();

  const [{ data }, { data: prods }] = await Promise.all([
    supabase.from("categories").select("id, name, slug, icon, description, sort_order, active, area, site_visible").order("sort_order").order("name"),
    supabase.from("products").select("category_id, active"),
  ]);
  // painel por área (ROADMAP A4): em Solar, as categorias de kits; em Mobilidade, as outras
  const area = await getAdminAreaCookie();
  const inArea = (c: { area?: string | null }) => !area || area === "geral" || (area === "solar" ? c.area === "solar" : c.area !== "solar");
  const cats = ((data ?? []) as Cat[]).filter(inArea);
  const editing = cats.find((c) => c.id === editar) ?? null;
  const count = (id: string) => (prods ?? []).filter((p) => p.category_id === id);

  return (
    <>
      <PageHeader
        title={area === "solar" ? "Categorias de kits" : "Categorias"}
        desc="Organizam o menu da loja, os filtros do catálogo e os cupons por categoria."
        actions={canWrite && <Link href="/admin/categorias#formulario" className={btn(editing ? "primary" : "default", "sm")}>+ Nova categoria</Link>}
      />
      <Flash ok={ok} erro={erro} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_400px]">
        <Card>
          <table className="rtable w-full text-sm">
            <thead>
              <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Ordem</th>
                <th className="px-4 py-3 font-semibold">Categoria</th>
                <th className="px-4 py-3 font-semibold">Produtos</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {cats.map((c, i) => {
                const ps = count(c.id);
                return (
                  <tr key={c.id} className={`border-t border-line-2 ${c.id === editar ? "bg-brand-50" : ""} ${c.active ? "" : "text-muted"}`}>
                    <td data-label="Posição no menu" className="px-4 py-3">
                      {canWrite && (
                        <div className="flex gap-1">
                          <form action={moveCategory.bind(null, c.id, "up")}>
                            <button disabled={i === 0} aria-label="Subir" className="h-10 w-10 rounded-lg border border-line bg-white text-sm disabled:opacity-30 lg:h-7 lg:w-7 lg:text-xs">↑</button>
                          </form>
                          <form action={moveCategory.bind(null, c.id, "down")}>
                            <button disabled={i === cats.length - 1} aria-label="Descer" className="h-10 w-10 rounded-lg border border-line bg-white text-sm disabled:opacity-30 lg:h-7 lg:w-7 lg:text-xs">↓</button>
                          </form>
                        </div>
                      )}
                    </td>
                    <td data-main className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-bg text-xl">{c.icon ?? "⚡"}</span>
                        <span>
                          <b className="block">{c.name}</b>
                          <span className="text-xs text-muted">/catalogo?categoria={c.slug}</span>
                        </span>
                      </div>
                    </td>
                    <td data-label="Produtos" className="px-4 py-3">
                      {ps.length}
                      {ps.some((p) => !p.active) && <span className="text-xs text-muted"> ({ps.filter((p) => p.active).length} ativos)</span>}
                    </td>
                    <td data-label="Status" className="px-4 py-3"><Chip tone={c.active ? "ok" : "neutral"}>{c.active ? "Ativa" : "Inativa"}</Chip>{" "}{(c as { site_visible?: boolean }).site_visible === false && <Chip tone="neutral">Só no painel</Chip>}</td>
                    <td data-actions className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        <Link href={`/admin/produtos?cat=${c.id}&status=todos`} className={btn("ghost", "sm")}>Ver produtos</Link>
                        <Link href={`/admin/categorias?editar=${c.id}#formulario`} className={btn("default", "sm")}>{canWrite ? "Editar" : "Ver"}</Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        <div id="formulario" className="scroll-mt-24 space-y-5 xl:sticky xl:top-6">
          <Card className="p-5 sm:p-6">
            <form action={saveCategory.bind(null, editing?.id ?? null)} key={editing?.id ?? "nova"}>
              <fieldset disabled={!canWrite}>
                <Section first title={editing ? `Editar: ${editing.name}` : "Nova categoria"}>
                  <div className="grid gap-x-4 sm:grid-cols-[90px_1fr]">
                    <Field label="Ícone" hint="Um emoji.">
                      <input name="icon" defaultValue={editing?.icon ?? ""} placeholder="🛴" className={`${inputCls} text-center text-xl`} />
                    </Field>
                    <Field label="Nome" required>
                      <input name="name" required defaultValue={editing?.name} placeholder="Ex.: Scooters" className={inputCls} />
                    </Field>
                  </div>
                  <Field label="Área do site" hint="Em qual lado do site a categoria aparece. Kits solares: Energia solar.">
                    <select name="area" defaultValue={editing?.area ?? (area === "solar" ? "solar" : "mobilidade")} className={inputCls}>
                      <option value="mobilidade">🛵 Mobilidade elétrica</option>
                      <option value="solar">☀️ Energia solar</option>
                    </select>
                  </Field>
                  <Field label="Endereço (slug)" hint="Vazio = gerado pelo nome. Mudar quebra links já divulgados.">
                    <input name="slug" defaultValue={editing?.slug ?? ""} placeholder="gerado-automaticamente" className={inputCls} />
                  </Field>
                  <Field label="Descrição" hint="Opcional. Para uso futuro no topo da página da categoria.">
                    <input name="description" defaultValue={editing?.description ?? ""} className={inputCls} />
                  </Field>
                  <input type="hidden" name="sort_order" value={editing?.sort_order ?? (cats.length + 1) * 10} />
                  <div className="mt-5">
                    <Toggle name="active" defaultChecked={editing ? editing.active !== false : true} label="Ativa" hint="Inativa some do menu e dos filtros. Os produtos continuam no painel." />
                  </div>
                  <div className="mt-3">
                    <Toggle
                      name="site_visible"
                      defaultChecked={editing ? (editing as { site_visible?: boolean }).site_visible !== false : true}
                      label="Aparece no site"
                      hint="Desligada: a categoria e os produtos dela ficam só no painel (ex.: peças solares que montam os kits)."
                    />
                  </div>
                </Section>
                {canWrite && (
                  <div className="mt-6 flex flex-wrap gap-2">
                    <SubmitButton className={btn("primary")}>{editing ? "Salvar" : "Criar categoria"}</SubmitButton>
                    {editing && <Link href="/admin/categorias" className={btn("ghost")}>Cancelar</Link>}
                  </div>
                )}
              </fieldset>
            </form>
            {canWrite && editing && count(editing.id).length === 0 && (
              <form action={deleteCategory.bind(null, editing.id)} className="mt-4 border-t border-line-2 pt-4">
                <SubmitButton confirm={`Excluir a categoria ${editing.name}?`} className={btn("danger", "sm")}>Excluir categoria</SubmitButton>
              </form>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
