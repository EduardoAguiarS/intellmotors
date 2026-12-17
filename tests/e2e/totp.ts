import { createHmac } from "node:crypto";

/*
 * Código de 6 números da verificação em duas etapas (TOTP, RFC 6238: SHA-1, 30 s), o mesmo que o aplicativo
 * autenticador mostra. Os testes de tela entram no painel com o Superadmin, para quem ela é obrigatória.
 */
function base32(secret: string) {
  const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alfabeto.indexOf(c).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export const passoAtual = (agora = Date.now()) => Math.floor(agora / 30_000);

export function totp(secret: string, passo = passoAtual()) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(passo));
  const h = createHmac("sha1", base32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

let ultimo = -1;
/** Código ainda não usado nesta execução (o mesmo código não vale duas vezes): espera a próxima janela se preciso. */
export async function codigoNovo(secret: string) {
  while (passoAtual() <= ultimo) await new Promise((r) => setTimeout(r, 1000));
  ultimo = passoAtual();
  return totp(secret, ultimo);
}
