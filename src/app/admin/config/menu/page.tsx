import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { ADMIN_NAV, menuKey } from "@/lib/admin-nav";
import { ADMIN_AREAS } from "@/lib/admin-area";
import { createClient } from "@/lib/supabase/server";
import { Card, Flash, PageHeader, btn } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { saveMenu } from "./actions";

export const metadata = { title: "Menu do painel" };


/** Configurações → Menu do painel (0082): o Superadmin esconde o que a loja não usa. */
export default async function MenuPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const staff = await requirePermission("settings", "read");
  if (!staff.role.is_superadmin) redirect("/admin/config");
  const { ok, erro } = await searchParams;

  const supabase = await createClient();
  const { data } = await supabase.from("store_settings").select("hidden_menu").eq("id", 1).maybeSingle();
  const hidden = new Set<string>(data?.hidden_menu ?? []);

  return (
    <>
      <PageHeader
        title="Menu do painel"
        desc="Esconda do painel o que a loja não usa. Vale para toda a equipe. Nenhum dado é apagado e o site não muda: religar devolve tudo como estava."
        actions={<Link href="/admin/config" className={btn("ghost", "sm")}>← Configurações</Link>}
      />
      <Flash ok={ok} erro={erro} />

      <form action={saveMenu}>
        <div className="grid items-start gap-5 lg:grid-cols-3">
          {ADMIN_AREAS.map(({ id: area, label, icon }) => {
            const items = ADMIN_NAV.filter((i) => i.area === area && !i.soon);
            return (
              <Card key={area} className="p-5">
                <h2 className="font-display text-lg font-semibold">{icon} {label}</h2>
                <ul className="mt-3 divide-y divide-line-2">
                  {items.map((i) => {
                    const key = menuKey(i);
                    return (
                      <li key={key} className="py-2.5">
                        <label className={`flex items-center gap-3 ${i.fixed ? "opacity-60" : "cursor-pointer"}`}>
                          <input
                            type="checkbox"
                            name={i.fixed ? undefined : `on_${key}`}
                            defaultChecked={i.fixed || !hidden.has(key)}
                            disabled={i.fixed}
                            className="h-5 w-5 shrink-0 accent-brand"
                          />
                          <span aria-hidden className="text-lg">{i.icon}</span>
                          <span className="min-w-0 flex-1 text-sm">
                            {i.label}
                            {i.fixed && <span className="block text-xs text-muted">sempre ligado</span>}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}
        </div>
        <p className="mt-4 text-[13px] text-muted">
          Painel e Notificações aparecem em todas as áreas e ficam sempre ligados. Desligar todos os itens de uma área
          esconde a área inteira da chave Solar | Mobilidade | Geral. Quem abrir uma tela desligada pelo endereço ou por um
          aviso vê “Módulo desligado”.
        </p>
        <SubmitButton className={`${btn("primary")} mt-5 w-full sm:w-auto`}>Salvar menu</SubmitButton>
      </form>
    </>
  );
}
