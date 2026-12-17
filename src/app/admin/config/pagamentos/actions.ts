"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";
import { GATEWAYS, enableProblems, gatewayName } from "@/lib/payment-gateway";
import { fetchGatewayStatus, hasPublicKey, isProduction } from "@/lib/payment-status";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const PATH = "/admin/config/pagamentos";

function back(kind: "ok" | "erro", msg: string): never {
  redirect(`${PATH}?${kind}=${encodeURIComponent(msg)}`);
}

/**
 * Salva o gateway e liga/desliga Pix e cartão online (0080). Desligar é sempre aceito. Ligar algo que estava
 * desligado só passa se a conexão com o gateway estiver ok (chave secreta válida, aviso automático configurado e,
 * para o cartão, a chave pública), e nunca com o modo de teste na instalação de produção.
 */
export async function savePayments(fd: FormData) {
  const staff = await getStaff();
  if (!staff?.role.is_superadmin) back("erro", "Só o Superadmin pode alterar as formas de pagamento.");

  const gateway = String(fd.get("payment_gateway") ?? "mercadopago");
  const g = GATEWAYS.find((x) => x.id === gateway);
  if (!g || !g.available) back("erro", `${gatewayName(gateway)} ainda não está disponível.`);
  const pix = fd.get("online_pix_enabled") === "on";
  const card = fd.get("online_card_enabled") === "on";

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("store_settings")
    .select("payment_gateway, online_pix_enabled, online_card_enabled")
    .eq("id", 1)
    .maybeSingle();
  const turningOn = (pix && !before?.online_pix_enabled) || (card && !before?.online_card_enabled) || (gateway !== before?.payment_gateway && (pix || card));

  if (turningOn) {
    const status = await fetchGatewayStatus(gateway);
    if (!status) back("erro", "Não foi possível testar a conexão agora (a verificação não respondeu). Nada foi ligado.");
    const problems = enableProblems(status, { card: card && !before?.online_card_enabled, publicKey: hasPublicKey() });
    if (status.test_mode && isProduction())
      problems.push("o gateway está em modo de teste (MP_TEST_MODE); na loja de verdade ele precisa estar desligado");
    if (problems.length) back("erro", `Não liguei o pagamento online: ${problems.join("; ")}.`);
  }

  const values = { payment_gateway: gateway, online_pix_enabled: pix, online_card_enabled: card, updated_by: staff.user_id };
  const { error } = await supabase.from("store_settings").update(values).eq("id", 1);
  if (error) back("erro", `Erro ao salvar: ${error.message}`);

  await createServiceClient().from("audit_log").insert({
    actor: staff.user_id,
    action: "settings.payments",
    entity: "store_settings",
    entity_id: "1",
    data: values,
  });

  revalidatePath("/", "layout");
  const on = [pix && "Pix", card && "cartão"].filter(Boolean).join(" e ");
  back("ok", on ? `Salvo. No site: ${on} online, e combinar com o vendedor.` : "Salvo. No site, só combinar com o vendedor (pagamento online desligado).");
}
