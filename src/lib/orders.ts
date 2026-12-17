/** Rótulos e mensagens de pedido. Arquivo puro (servidor e navegador). */

export type PaymentMethod = "mercadopago_pix" | "mercadopago_card" | "seller_direct";
export type DeliveryMethod = "delivery" | "pickup";

export const ORDER_STATUS: Record<string, { label: string; tone: "ok" | "warn" | "bad" | "info" | "neutral" }> = {
  awaiting_payment: { label: "Aguardando pagamento", tone: "warn" },
  paid: { label: "Pago", tone: "ok" },
  preparing: { label: "Em separação", tone: "info" },
  out_for_delivery: { label: "Saiu para entrega", tone: "info" },
  ready_for_pickup: { label: "Pronto para retirada", tone: "info" },
  delivered: { label: "Entregue", tone: "neutral" },
  cancelled: { label: "Cancelado", tone: "bad" },
  expired: { label: "Expirado", tone: "bad" },
};

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  mercadopago_pix: "Pix",
  mercadopago_card: "Cartão de crédito",
  seller_direct: "Combinar com o vendedor",
};

/** Próximo passo do pedido no painel (depende de entrega ou retirada). */
export function nextStep(status: string, delivery: DeliveryMethod): { to: string; label: string } | null {
  if (status === "paid") return { to: "preparing", label: "Iniciar separação" };
  if (status === "preparing")
    return delivery === "pickup"
      ? { to: "ready_for_pickup", label: "Pronto para retirada" }
      : { to: "out_for_delivery", label: "Saiu para entrega" };
  if (status === "out_for_delivery" || status === "ready_for_pickup") return { to: "delivered", label: "Marcar como entregue" };
  return null;
}

export const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  paid: ["preparing"],
  preparing: ["out_for_delivery", "ready_for_pickup"],
  out_for_delivery: ["delivered"],
  ready_for_pickup: ["delivered"],
};

export const AUDIT_LABEL: Record<string, string> = {
  "order.manual_payment": "Pagamento confirmado manualmente",
  "order.status": "Status alterado",
  "order.cancel": "Pedido cancelado",
  "order.seller": "Vendedor",
  "order.payment": "Forma de pagamento",
  "order.invoice": "Nota fiscal",
  "payment.after_expiry": "Pagamento recebido depois de expirar (verificar estorno)",
  "payment.amount_mismatch": "Valor pago diferente do total (verificar)",
  "payment.reconciled": "Pagamento confirmado pela verificação no Mercado Pago (o aviso automático não tinha chegado)",
  "release.approve": "Venda liberada",
  "release.refuse": "Solicitação recusada",
  "order.manual_create": "Pedido manual registrado no painel",
  "order.customer_change_payment": "Cliente desfez o pedido para trocar a forma de pagamento",
};

export type ErrorField = "profile" | "address" | "coupon" | "cart" | "release" | null;

/** Códigos levantados por checkout_calc / create_order → mensagem para o cliente. */
export function checkoutError(code: string): { field: ErrorField; text: string } {
  if (code.startsWith("insufficient_stock"))
    return { field: "cart", text: "Algum item do carrinho acabou de esgotar ou mudou de quantidade. Confira o carrinho." };
  const map: Record<string, { field: ErrorField; text: string }> = {
    not_authenticated: { field: null, text: "Sua sessão expirou. Entre de novo para finalizar." },
    profile_incomplete: { field: "profile", text: "Complete seus dados: nome, WhatsApp, CPF e data de nascimento." },
    address_incomplete: { field: "address", text: "Complete o endereço de entrega (CEP, rua, número, cidade e UF)." },
    cart_empty: { field: "cart", text: "Seu carrinho está vazio." },
    cep_invalid: { field: "address", text: "Digite os 8 números do CEP." },
    cep_not_served: { field: "address", text: "Ainda não entregamos nesse CEP. Escolha retirada na loja ou consulte pelo WhatsApp." },
    release_token_invalid: { field: "release", text: "Este link de liberação expirou ou já foi usado. Fale com a loja pelo WhatsApp." },
    release_cep_mismatch: { field: "address", text: "A liberação vale só para o CEP combinado com a loja." },
    coupon_invalid: { field: "coupon", text: "Cupom inválido ou expirado." },
    coupon_exhausted: { field: "coupon", text: "Este cupom já atingiu o limite de usos." },
    coupon_user_limit: { field: "coupon", text: "Você já usou este cupom." },
    coupon_min_subtotal: { field: "coupon", text: "Os produtos válidos para este cupom não atingiram o valor mínimo." },
    coupon_not_applicable: { field: "coupon", text: "Este cupom não vale para os produtos do seu carrinho." },
    // multiloja (0043)
    coupon_store: { field: "coupon", text: "Este cupom não vale na loja escolhida." },
    pickup_unavailable: { field: "address", text: "Esta loja não tem retirada. Escolha a entrega." },
    // formas de pagamento (0080): a loja desligou o Pix ou o cartão enquanto o cliente estava no checkout
    payment_unavailable: { field: null, text: "Essa forma de pagamento não está disponível agora. Atualize a página e escolha outra." },
  };
  return map[code] ?? { field: null, text: "Não foi possível concluir. Tente de novo em instantes." };
}
