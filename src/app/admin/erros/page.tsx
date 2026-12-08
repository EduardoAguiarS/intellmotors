import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { Card, Flash, PageHeader, btn } from "@/components/admin/ui";
import { sendTestAlert } from "./actions";

export const metadata = { title: "Erros do site" };

const KIND: Record<string, string> = { render: "Página", action: "Ação (formulário)", route: "Rota / API", proxy: "Middleware", teste: "Teste" };

/** Erros do servidor dos últimos 30 dias (0075). Só Superadmin vê (regra do banco). */
export default async function ErrosPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const me = await getStaff();
  if (!me || !can(me, "settings", "write")) redirect("/admin");
  const { ok, erro } = await searchParams;
  const { data } = await (await createClient())
    .from("app_errors")
    .select("id, created_at, kind, path, message, notified")
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = data ?? [];
  return (
    <>
      <PageHeader
        title="Erros do site"
        desc="O que deu errado no servidor nos últimos 30 dias. Cada erro novo avisa os Superadmins no celular (o mesmo erro, no máximo 1 vez a cada 30 min)."
        actions={
          <form action={sendTestAlert}>
            <button className={btn("default", "sm")}>Enviar alerta de teste</button>
          </form>
        }
      />
      <Flash ok={ok} erro={erro} />
      <Card className="p-4 sm:p-6">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">Nenhum erro registrado. 🎉</p>
        ) : (
          <table className="rtable w-full text-sm">
            <thead>
              <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
                <th className="py-2 pr-3">Quando</th>
                <th className="py-2 pr-3">Onde</th>
                <th className="py-2 pr-3">Erro</th>
                <th className="py-2">Aviso</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line-2 align-top">
                  <td data-label="Quando" className="whitespace-nowrap py-2 pr-3 text-muted">{fmtDateTime(r.created_at)}</td>
                  <td data-main="" className="py-2 pr-3">
                    <span className="block font-medium">{r.path || "—"}</span>
                    <span className="text-xs text-muted">{KIND[r.kind] ?? r.kind}</span>
                  </td>
                  <td data-label="Erro" className="py-2 pr-3 font-mono text-[12.5px]">{r.message}</td>
                  <td data-label="Aviso" className="py-2 text-muted">{r.notified ? "📲 enviado" : "repetido"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
