/*
 * Vitrine da home (ROADMAP M1, decidido em 22/11): produto esgotado NA LOJA ESCOLHIDA não aparece nos destaques,
 * na Escolha do Binho nem nas Novidades; volta sozinho quando repõe. Catálogo e busca continuam mostrando.
 * `soldOut` vem de toCards() com o estoque da loja do site (getSiteStockMap, multiloja).
 */
export function inShowcase<T extends { soldOut: boolean }>(products: T[]): T[] {
  return products.filter((p) => !p.soldOut);
}
