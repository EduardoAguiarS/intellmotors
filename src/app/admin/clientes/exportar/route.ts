import { can, getStaff } from "@/lib/auth";
import { filterSortCustomers, fmtPhone, listCustomers } from "@/lib/customers";
import { customerStoreIds, getStoreScope } from "@/lib/admin-store";
import { fmtDate } from "@/lib/format";

/**
 * Planilha de clientes (CSV que abre direto no Excel em português: separador ";" e acentos certos).
 * Respeita a busca e os filtros da tela.
 */
export async function GET(req: Request) {
  const staff = await getStaff();
  // permissão "Baixar a planilha de clientes" (0083): ver a lista não basta
  if (!staff || !can(staff, "customers", "read") || !can(staff, "customers", "export"))
    return new Response("Seu cargo não pode baixar a planilha de clientes.", { status: 403 });

  const sp = new URL(req.url).searchParams;
  // multiloja: a planilha segue a mesma loja da tela (quem é só de algumas lojas exporta só os clientes delas)
  const ids = customerStoreIds(await getStoreScope(staff.user_id));
  const rows = filterSortCustomers(await listCustomers(ids), {
    q: sp.get("q") ?? "",
    filtro: sp.get("filtro") ?? "todos",
    ordem: sp.get("ordem") ?? "recentes",
  });

  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const date = (iso: string | null) => fmtDate(iso, ""); // horário de Brasília sempre
  const money = (c: number) => (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const header = ["Nome", "E-mail", "WhatsApp", "CPF", "Cidade", "UF", "Cliente desde", "Pedidos pagos", "Total gasto (R$)", "Última compra", "Cadastro por"];
  const lines = rows.map((c) =>
    [
      c.name,
      c.email,
      fmtPhone(c.whatsapp),
      c.cpf,
      c.city,
      c.state,
      date(c.createdAt),
      c.orders,
      money(c.spent),
      date(c.lastOrder),
      c.provider === "google" ? "Google" : "E-mail",
    ]
      .map(cell)
      .join(";")
  );

  const csv = "\uFEFF" + [header.join(";"), ...lines].join("\r\n"); // BOM: Excel reconhece os acentos
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clientes-intellmotors-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
