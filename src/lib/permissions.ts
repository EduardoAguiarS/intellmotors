/**
 * Áreas do painel que um cargo pode acessar ("módulos" em role_permissions).
 * Cada área tem dois níveis: ver (read) e ver e editar (write).
 * Arquivo puro (servidor e navegador).
 */
export const MODULES: { id: string; label: string; hint: string }[] = [
  { id: "orders", label: "Pedidos", hint: "Ver pedidos, confirmar pagamento, separar, entregar, cancelar, venda manual." },
  { id: "releases", label: "Liberação de vendas", hint: "Pedidos de entrega fora da área." },
  { id: "coupons", label: "Cupons", hint: "Criar e desativar cupons." },
  { id: "customers", label: "Clientes", hint: "Lista de clientes e contatos (a planilha é a permissão “Baixar a planilha de clientes”)." },
  { id: "products", label: "Produtos e categorias", hint: "Cadastro, preços, fotos e vídeos." },
  { id: "inventory", label: "Estoque", hint: "Entradas, ajustes e histórico." },
  { id: "costs", label: "Custo e margem", hint: "Ver custo de compra, custo médio, margem e valor do estoque. Quem só tem Estoque lança o custo na entrada, mas não vê." },
  { id: "content", label: "Home e destaques", hint: "Banners, destaques e janela de abertura." },
  { id: "areas", label: "Áreas atendidas", hint: "CEPs e taxas de entrega." },
  { id: "support", label: "Suporte", hint: "Chamados de manutenção, garantia e dúvidas." },
  { id: "solar", label: "Energia solar", hint: "Pedidos de orçamento de energia solar e as perguntas do formulário." },
  { id: "agenda", label: "Agenda", hint: "Visitas técnicas, instalações, manutenções e homologações. Quem é escalado vê os próprios compromissos mesmo sem esta área." },
  { id: "newsletter", label: "Avise-me", hint: "Quem está esperando produto voltar." },
  { id: "settings", label: "Configurações", hint: "Pix, parcelas, prazos e selo do dono." },
  { id: "stores", label: "Lojas", hint: "Cadastro das lojas: endereço, WhatsApp, horário, ativar e desativar." },
  { id: "staff", label: "Equipe e cargos", hint: "Adicionar pessoas e mudar permissões." },
];

export type Level = "none" | "read" | "write";

export const LEVELS: { id: Level; label: string }[] = [
  { id: "none", label: "Sem acesso" },
  { id: "read", label: "Só ver" },
  { id: "write", label: "Ver e editar" },
];

/** Nível de um módulo a partir da lista de permissões do cargo. */
export function levelOf(perms: { module: string; action: string }[], module: string): Level {
  if (perms.some((p) => p.module === module && p.action === "write")) return "write";
  if (perms.some((p) => p.module === module && p.action === "read")) return "read";
  return "none";
}

/**
 * Permissões especiais dentro de uma área (0066, decisões de 05/12/2026). Ficam em role_permissions com a ação abaixo
 * e só valem com a área ligada (ver ou editar). Superadmin tem todas.
 */
export type SpecialAction = "team" | "change_seller" | "assign_seller" | "export";

export const SPECIAL_PERMS: { module: string; action: SpecialAction; label: string; hint: string }[] = [
  { module: "orders", action: "team", label: "Ver as vendas da equipe toda", hint: "Sem isto, a pessoa vê só as vendas dela e as compras do site que ainda não têm vendedor." },
  { module: "orders", action: "change_seller", label: "Trocar o vendedor de venda manual em andamento", hint: "Para corrigir venda lançada na conta errada, antes de ser entregue." },
  { module: "orders", action: "export", label: "Exportar os relatórios de vendas", hint: "Botões de imprimir/salvar PDF e de baixar a planilha em Relatórios (Mobilidade e Geral)." },
  { module: "orders", action: "assign_seller", label: "Atribuir e trocar o vendedor de qualquer venda", hint: "Gestor: inclusive compras do site e vendas já entregues." },
  { module: "solar", action: "team", label: "Ver os orçamentos da equipe toda", hint: "Sem isto, a pessoa vê só os orçamentos dela e os novos sem responsável." },
  { module: "solar", action: "export", label: "Exportar os relatórios de energia solar", hint: "Botões de imprimir/salvar PDF e de baixar a planilha em Relatórios (Solar)." },
  { module: "solar", action: "assign_seller", label: "Trocar o responsável de qualquer orçamento", hint: "Gestor: depois de Fechado, só quem tem isto troca o responsável." },
  { module: "customers", action: "export", label: "Baixar a planilha de clientes", hint: "A planilha leva nome, CPF, WhatsApp e e-mail. Sem isto, a pessoa vê a lista mas não baixa." },
  { module: "staff", action: "team", label: "Ver metas, vendas, salário e comissão da equipe", hint: "Gestor. Sem isto, cada pessoa vê só o próprio desempenho. Com editar em Equipe, configura salário e comissão." },
];

/** O cargo tem esta permissão especial? */
export function hasSpecial(perms: { module: string; action: string }[], module: string, action: SpecialAction) {
  return perms.some((p) => p.module === module && p.action === action);
}
