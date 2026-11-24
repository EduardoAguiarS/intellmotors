/**
 * Áreas do painel que um cargo pode acessar ("módulos" em role_permissions).
 * Cada área tem dois níveis: ver (read) e ver e editar (write).
 * Arquivo puro (servidor e navegador).
 */
export const MODULES: { id: string; label: string; hint: string }[] = [
  { id: "orders", label: "Pedidos", hint: "Ver pedidos, confirmar pagamento, separar, entregar, cancelar, venda manual." },
  { id: "releases", label: "Liberação de vendas", hint: "Pedidos de entrega fora da área." },
  { id: "coupons", label: "Cupons", hint: "Criar e desativar cupons." },
  { id: "customers", label: "Clientes", hint: "Lista de clientes, contatos e exportação." },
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
