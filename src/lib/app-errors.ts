/**
 * Alerta de erros (0075): registra o erro do servidor e avisa os Superadmins no celular (no máximo 1 vez a cada
 * 30 min para o mesmo erro). Só servidor. Em desenvolvimento só registra com REPORT_DEV_ERRORS=on.
 */
import { createServiceClient } from "@/lib/supabase/server";

/** redirect(), notFound() e afins não são erro: são o Next mudando de página. */
const IGNORE = /NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR_FALLBACK)/;

export async function reportAppError(kind: string, path: string | null, message: string, digest?: string | null, force = false) {
  if (!force && process.env.NODE_ENV !== "production" && process.env.REPORT_DEV_ERRORS !== "on") return;
  if (IGNORE.test(digest ?? "") || IGNORE.test(message)) return;
  try {
    await createServiceClient().rpc("report_app_error", {
      p_kind: kind,
      p_path: path ?? "",
      p_message: message.slice(0, 500),
      p_digest: digest ?? "",
    });
  } catch {
    // o alerta nunca derruba a página
  }
}
