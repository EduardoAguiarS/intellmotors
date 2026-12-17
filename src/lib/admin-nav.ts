import type { AdminArea } from "@/lib/admin-area";

/*
 * Menu do painel (lista única, usada pelo layout e pelo gerenciador de menu em Configurações → Menu do painel).
 * O gerenciador guarda em store_settings.hidden_menu as chaves "área:endereço" dos itens desligados (0082).
 */

export type AdminMenuItem = {
  href: string;
  label: string;
  short: string;
  icon: string;
  module: string | null;
  area: AdminArea | null;
  soon?: boolean;
  /** true = não pode ser desligado no gerenciador de menu (evita trancar o painel) */
  fixed?: boolean;
};

// Painel por área (ROADMAP A4): área null = aparece nas três (Painel e Notificações).
// Produtos, Categorias e Home aparecem em Solar e em Mobilidade, com o nome de cada área.
// soon: true = tela ainda não construída; short: nome curto da barra de baixo do celular
export const ADMIN_NAV: AdminMenuItem[] = [
  { href: "/admin", label: "Painel", short: "Início", icon: "📊", module: null, area: null, fixed: true },
  { href: "/admin/notificacoes", label: "Notificações", short: "Avisos", icon: "🔔", module: null, area: null, fixed: true },
  // ☀️ Solar
  { href: "/admin/solar", label: "Orçamentos", short: "Orçamentos", icon: "☀️", module: "solar", area: "solar" },
  { href: "/admin/agenda", label: "Agenda", short: "Agenda", icon: "📅", module: "agenda", area: "solar" },
  { href: "/admin/produtos", label: "Kits", short: "Kits", icon: "🔆", module: "products", area: "solar" },
  { href: "/admin/produtos?tipo=pecas", label: "Peças e materiais", short: "Peças", icon: "🔩", module: "products", area: "solar" },
  { href: "/admin/estoque", label: "Estoque de peças", short: "Estoque", icon: "📋", module: "inventory", area: "solar" },
  { href: "/admin/categorias", label: "Categorias de kits", short: "Categorias", icon: "🗂️", module: "products", area: "solar" },
  { href: "/admin/solar/perguntas", label: "Perguntas do formulário", short: "Perguntas", icon: "📝", module: "solar", area: "solar" },
  { href: "/admin/relatorios", label: "Relatórios", short: "Relatórios", icon: "📈", module: "solar", area: "solar" },
  { href: "/admin/home", label: "Home solar: banners e kits", short: "Home", icon: "🖼️", module: "content", area: "solar" },
  // 🛵 Mobilidade
  { href: "/admin/pedidos", label: "Pedidos", short: "Pedidos", icon: "📦", module: "orders", area: "mobilidade" },
  { href: "/admin/liberacoes", label: "Liberação de vendas", short: "Liberações", icon: "📍", module: "releases", area: "mobilidade" },
  { href: "/admin/cupons", label: "Cupons", short: "Cupons", icon: "🏷️", module: "coupons", area: "mobilidade" },
  { href: "/admin/produtos", label: "Produtos", short: "Produtos", icon: "🛴", module: "products", area: "mobilidade" },
  { href: "/admin/categorias", label: "Categorias", short: "Categorias", icon: "🗂️", module: "products", area: "mobilidade" },
  { href: "/admin/estoque", label: "Estoque", short: "Estoque", icon: "📋", module: "inventory", area: "mobilidade" },
  { href: "/admin/relatorios", label: "Relatórios", short: "Relatórios", icon: "📈", module: "orders", area: "mobilidade" },
  { href: "/admin/home", label: "Home e destaques", short: "Home", icon: "🖼️", module: "content", area: "mobilidade" },
  // ⚙️ Geral
  { href: "/admin/relatorios", label: "Relatórios", short: "Relatórios", icon: "📈", module: "orders", area: "geral" },
  { href: "/admin/metas", label: "Metas do mês", short: "Metas", icon: "🎯", module: "stores", area: "geral" },
  { href: "/admin/desempenho", label: "Desempenho", short: "Desempenho", icon: "🏆", module: null, area: "geral" },
  { href: "/admin/visao-lojas", label: "Visão das lojas", short: "Lojas", icon: "🗺️", module: "staff", area: "geral" },
  { href: "/admin/erros", label: "Erros do site", short: "Erros", icon: "🧯", module: "settings", area: "geral" },
  { href: "/admin/seguranca", label: "Duas etapas", short: "2 etapas", icon: "🔐", module: null, area: "geral", fixed: true },
  { href: "/admin?tour=1", label: "Ver o tour", short: "Tour", icon: "🧭", module: null, area: "geral", fixed: true },
  { href: "/admin/clientes", label: "Clientes", short: "Clientes", icon: "👤", module: "customers", area: "geral" },
  { href: "/admin/suporte", label: "Suporte", short: "Suporte", icon: "🛠️", module: "support", area: "geral" },
  { href: "/admin/lojas", label: "Lojas", short: "Lojas", icon: "🏬", module: "stores", area: "geral" },
  { href: "/admin/areas", label: "Áreas atendidas", short: "Áreas", icon: "🗺️", module: "areas", area: "geral" },
  { href: "/admin/equipe", label: "Equipe e cargos", short: "Equipe", icon: "🔐", module: "staff", area: "geral", fixed: true },
  { href: "/admin/config", label: "Configurações", short: "Ajustes", icon: "⚙️", module: "settings", area: "geral", fixed: true },
];

/** Chave de um item no gerenciador de menu: "área:endereço" (o mesmo endereço pode estar em mais de uma área). */
export const menuKey = (i: Pick<AdminMenuItem, "area" | "href">) => `${i.area ?? "fixo"}:${i.href}`;

/** Itens que o gerenciador pode desligar. */
export const TOGGLABLE_NAV = ADMIN_NAV.filter((i) => !i.fixed && !i.soon);

const basePath = (href: string) => href.split("?")[0].split("#")[0];

/**
 * A tela aberta está desligada? Procura o item do menu cujo endereço mais combina com a página (o mais longo que é
 * prefixo dela) e diz se TODOS os itens com esse endereço estão desligados. Ex.: /admin/solar/perguntas pertence a
 * "Perguntas do formulário", não a "Orçamentos". Devolve o item (para o nome na tela) ou null se a tela está ligada.
 */
export function offPathFor(pathname: string, hidden: ReadonlySet<string>): AdminMenuItem | null {
  if (!hidden.size) return null;
  let best: string | null = null;
  for (const i of ADMIN_NAV) {
    const b = basePath(i.href);
    if ((pathname === b || pathname.startsWith(b + "/")) && (!best || b.length > best.length)) best = b;
  }
  if (!best || best === "/admin") return null;
  const same = ADMIN_NAV.filter((i) => basePath(i.href) === best);
  if (same.some((i) => i.fixed || !hidden.has(menuKey(i)))) return null;
  return same[0];
}
