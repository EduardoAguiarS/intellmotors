/**
 * Anexos da venda (0072): recibo de papel, comprovante de pagamento, contrato, assinatura, nota fiscal ou outro, num
 * pedido ou num orçamento solar. Só servidor (chave de serviço): quem chama já conferiu se a pessoa vê a venda.
 */
import { createServiceClient } from "@/lib/supabase/server";

export const ATTACH_KINDS = [
  { id: "recibo", label: "Recibo de papel" },
  { id: "comprovante", label: "Comprovante de pagamento" },
  { id: "contrato", label: "Contrato" },
  { id: "assinatura", label: "Assinatura do cliente" },
  { id: "nota", label: "Nota fiscal" },
  { id: "outro", label: "Outro" },
] as const;
export type AttachKind = (typeof ATTACH_KINDS)[number]["id"];
export const kindLabel = (k: string) => ATTACH_KINDS.find((x) => x.id === k)?.label ?? "Anexo";

export const ATTACH_BUCKET = "sale-files";
export const ATTACH_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
export const ATTACH_MAX = 5 * 1024 * 1024;

export type Attachment = {
  id: string;
  kind: string;
  name: string;
  mime: string;
  size_bytes: number;
  created_at: string;
  created_by: string | null;
  url: string | null;
};

/** Anexos de um pedido ("order") ou orçamento solar ("quote"), com link temporário (1 h) para ver ou baixar. */
export async function loadAttachments(target: "order" | "quote", id: string): Promise<Attachment[]> {
  const db = createServiceClient();
  const { data } = await db
    .from("sale_attachments")
    .select("id, kind, name, mime, size_bytes, created_at, created_by, path")
    .eq(target === "order" ? "order_id" : "quote_id", id)
    .order("created_at");
  const rows = data ?? [];
  return Promise.all(
    rows.map(async (r) => {
      const preview = r.mime.startsWith("image/") || r.mime === "application/pdf";
      const { data: s } = await db.storage
        .from(ATTACH_BUCKET)
        .createSignedUrl(r.path, 3600, preview ? undefined : { download: r.name });
      return { id: r.id, kind: r.kind, name: r.name, mime: r.mime, size_bytes: r.size_bytes, created_at: r.created_at, created_by: r.created_by, url: s?.signedUrl ?? null };
    })
  );
}
