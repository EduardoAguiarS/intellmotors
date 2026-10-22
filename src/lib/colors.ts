/**
 * Nome da variação → cor da amostra (bolinha). Reconhece os nomes mais comuns em português.
 * Variações que não são cor (ex.: "48V", "Padrão") retornam null e aparecem como botão de texto.
 */
const MAP: [RegExp, string][] = [
  [/preto|black|onix|ônix/i, "#1d1d1f"],
  [/branc|white|p[eé]rola/i, "#f5f5f7"],
  [/prata|silver|cromad/i, "#c7c7cc"],
  [/cinza|grafite|chumbo|gr[ae]y|titanium|tit[aâ]nio/i, "#7c7c80"],
  [/vermelh|red|vinho|bord[oô]/i, "#c8102e"],
  [/azul|blue|marinho|navy/i, "#1f4fa8"],
  [/verde|green|militar/i, "#2f6b4f"],
  [/amarel|yellow/i, "#f2c200"],
  [/laranja|orange/i, "#f7931e"],
  [/rosa|pink/i, "#e88aa8"],
  [/roxo|lil[aá]s|purple|violeta/i, "#6b4bd6"],
  [/dourad|gold/i, "#c9a227"],
  [/bege|creme|areia/i, "#d8c3a5"],
  [/marrom|brown|caf[eé]/i, "#6f4a32"],
];

export function colorOf(name: string): string | null {
  for (const [re, hex] of MAP) if (re.test(name)) return hex;
  return null;
}

/** Cores claras precisam de borda para aparecer sobre fundo branco. */
export const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 200;
};
