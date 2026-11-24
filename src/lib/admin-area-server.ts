import { cookies } from "next/headers";
import { ADMIN_AREA_COOKIE, isAdminArea, type AdminArea } from "./admin-area";

/** Área do painel escolhida (Solar, Mobilidade ou Geral), guardada no aparelho; null = ainda não escolhida. Só no servidor. */
export async function getAdminAreaCookie(): Promise<AdminArea | null> {
  const v = (await cookies()).get(ADMIN_AREA_COOKIE)?.value;
  return isAdminArea(v) ? v : null;
}
