/**
 * Painel separado por área (ROADMAP A4): Solar, Mobilidade e Geral.
 * Arquivo puro (servidor e navegador).
 */
export type AdminArea = "solar" | "mobilidade" | "geral";

/** ordem da chave do painel */
export const ADMIN_AREAS: { id: AdminArea; label: string; icon: string }[] = [
  { id: "solar", label: "Solar", icon: "☀️" },
  { id: "mobilidade", label: "Mobilidade", icon: "🛵" },
  { id: "geral", label: "Geral", icon: "⚙️" },
];

export const ADMIN_AREA_COOKIE = "painel_area";

export const isAdminArea = (v: unknown): v is AdminArea => v === "solar" || v === "mobilidade" || v === "geral";

/** telas que pertencem a uma área só; as comuns (Painel, Notificações, Produtos, Categorias, Home) seguem a área escolhida */
const PATH_AREA: [string, AdminArea][] = [
  ["/admin/solar", "solar"],
  ["/admin/agenda", "solar"],
  ["/admin/pedidos", "mobilidade"],
  ["/admin/liberacoes", "mobilidade"],
  ["/admin/cupons", "mobilidade"],
  ["/admin/estoque", "mobilidade"],
  ["/admin/clientes", "geral"],
  ["/admin/suporte", "geral"],
  ["/admin/lojas", "geral"],
  ["/admin/areas", "geral"],
  ["/admin/equipe", "geral"],
  ["/admin/config", "geral"],
];

/** área dona da página aberta (null = tela comum às três) */
export function areaOfPath(pathname: string): AdminArea | null {
  const hit = PATH_AREA.find(([p]) => pathname === p || pathname.startsWith(p + "/"));
  return hit ? hit[1] : null;
}

/** barra de baixo do celular: as telas mais usadas de cada área, em ordem (o que o cargo não vê é pulado; máximo 4) */
export const AREA_PRIMARY: Record<AdminArea, string[]> = {
  solar: ["/admin", "/admin/solar", "/admin/agenda", "/admin/produtos", "/admin/solar/perguntas"],
  mobilidade: ["/admin", "/admin/pedidos", "/admin/liberacoes", "/admin/produtos", "/admin/estoque"],
  geral: ["/admin", "/admin/clientes", "/admin/suporte", "/admin/lojas", "/admin/config"],
};

/** item do menu ativo: o caminho mais específico que bate (ex.: Perguntas do formulário, e não Orçamentos) */
export function activeHref(pathname: string, hrefs: string[], search = ""): string | null {
  // itens com ?filtro (ex.: Peças e materiais) só acendem com o mesmo filtro; o mais específico ganha
  const full = search ? pathname + "?" + search : pathname;
  return (
    hrefs
      .filter((h) =>
        h.includes("?")
          ? full === h || full.startsWith(h + "&")
          : h === "/admin" ? pathname === h : pathname === h || pathname.startsWith(h + "/")
      )
      .sort((a, b) => b.length - a.length)[0] ?? null
  );
}
