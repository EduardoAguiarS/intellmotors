import { can, type Staff } from "@/lib/auth";

/**
 * Verificação em duas etapas obrigatória (segurança S2, 08/12/2026): Superadmin e quem edita Equipe e cargos ou
 * Configurações. Os demais podem ativar em Painel → Geral → Duas etapas. Em desenvolvimento, só com MFA_OBRIGATORIA=on.
 */
export function mfaRequired(staff: Staff) {
  if (process.env.NODE_ENV !== "production" && process.env.MFA_OBRIGATORIA !== "on") return false;
  return staff.role.is_superadmin || can(staff, "staff", "write") || can(staff, "settings", "write");
}
