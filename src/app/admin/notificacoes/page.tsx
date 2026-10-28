import Link from "next/link";
import { can, getStaff } from "@/lib/auth";
import { redirect } from "next/navigation";
import { PUSH_TOPICS } from "@/lib/push-topics";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/admin/ui";
import { PushSettings } from "@/components/admin/push-settings";
import { getStoreScope, shortStoreName, storeFilterIds } from "@/lib/admin-store";

export const metadata = { title: "Notificações" };

const ago = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
};

export default async function NotificacoesPage() {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");

  // multiloja (3d-4): o banco só devolve avisos das áreas do cargo e das lojas da pessoa (0041);
  // aqui ainda segue a loja escolhida no seletor (aviso sem loja = da rede, aparece sempre)
  const scope = await getStoreScope(staff.user_id);
  const ids = storeFilterIds(scope);
  const showStore = scope.multi && !scope.current;
  const storeName = new Map(scope.stores.map((s) => [s.id, shortStoreName(s.name)]));
  let historyQuery = (await createClient())
    .from("staff_notifications")
    .select("id, topic, title, body, url, created_at, store_id")
    .order("created_at", { ascending: false })
    .limit(30);
  if (ids) historyQuery = historyQuery.or(`store_id.is.null,store_id.in.(${ids.join(",")})`);

  const [{ data: me }, { data: history }] = await Promise.all([
    createServiceClient().from("staff_users").select("push_muted").eq("user_id", staff.user_id).maybeSingle(),
    historyQuery,
  ]);
  const muted = new Set(me?.push_muted ?? []);
  const topics = PUSH_TOPICS.filter((t) => can(staff, t.id, "read")).map((t) => ({ ...t, muted: muted.has(t.id) }));
  const iconOf = new Map<string, string>(PUSH_TOPICS.map((t) => [t.id, t.icon]));

  return (
    <>
      <PageHeader
        title="Notificações"
        desc={
          <>
            Avisos no celular quando algo precisa de você, mesmo com o painel fechado.
            {(scope.multi || !scope.canAll) && (
              <> Você recebe os avisos {scope.canAll ? "de todas as lojas" : <>de <b className="text-ink">🏬 {scope.stores.map((s) => s.name).join(", ")}</b></>}.</>
            )}
          </>
        }
      />
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_1fr]">
        <PushSettings vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} topics={topics} />

        <Card>
          <h2 className="font-display px-4 pt-4 text-[15px] font-semibold sm:px-6 sm:pt-6">Últimos avisos</h2>
          {(history ?? []).length === 0 ? (
            <p className="px-4 pb-6 pt-2 text-sm text-muted sm:px-6">Nenhum aviso ainda. Eles aparecem aqui assim que algo acontecer na loja.</p>
          ) : (
            <ul className="mt-2">
              {(history ?? []).map((n) => (
                <li key={n.id} className="border-t border-line-2">
                  <Link href={n.url} className="flex gap-3 px-4 py-3 transition hover:bg-bg/60 active:bg-bg sm:px-6">
                    <span className="mt-0.5 text-[18px]" aria-hidden>{iconOf.get(n.topic) ?? "🔔"}</span>
                    <span className="min-w-0 flex-1">
                      <b className="block text-[14px] leading-snug">{n.title}</b>
                      {n.body && <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted">{n.body}</span>}
                      {showStore && n.store_id && <span className="mt-0.5 block text-xs text-muted">🏬 {storeName.get(n.store_id) ?? "loja"}</span>}
                    </span>
                    <span className="shrink-0 text-xs text-muted">{ago(n.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
