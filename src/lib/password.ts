/**
 * Regra de senha (segurança S2, 08/12/2026): pelo menos 8 caracteres, com letras e números, sem o e-mail ou o CPF
 * e fora da lista das senhas mais óbvias. Arquivo puro, testado em tests/unit/senha.test.ts.
 */
const COMMON = new Set([
  "12345678", "123456789", "1234567890", "87654321", "password", "password1", "senha123", "senha1234", "abc12345",
  "qwerty123", "intell123", "mudar123", "brasil123", "admin123", "a1b2c3d4", "12345abc", "abcd1234",
]);

export function passwordProblem(pw: string, ctx: { email?: string | null; cpf?: string | null } = {}): string | null {
  if (pw.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (!/[A-Za-zÀ-ÿ]/.test(pw) || !/\d/.test(pw)) return "Use letras e números na senha.";
  const lower = pw.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(pw)) return "Essa senha é fácil de adivinhar. Escolha outra.";
  const user = (ctx.email ?? "").split("@")[0].toLowerCase();
  if (user.length >= 4 && lower.includes(user)) return "A senha não pode conter o seu e-mail.";
  const cpf = (ctx.cpf ?? "").replace(/\D/g, "");
  if (cpf.length >= 6 && pw.replace(/\D/g, "").includes(cpf.slice(0, 6))) return "A senha não pode conter o seu CPF.";
  return null;
}
