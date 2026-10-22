// Acesso ao Mercado Pago (API de Orders). Roda só nas Edge Functions: o Access Token nunca vai ao navegador.
import { createClient } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export function adminClient() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

export function mpFetch(path: string, init: RequestInit = {}) {
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (!token) throw new Error("MP_ACCESS_TOKEN não configurado (npx supabase secrets set MP_ACCESS_TOKEN=...)");
  return fetch(`https://api.mercadopago.com${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });
}

/** Centavos → "4091.00" (a API de Orders recebe valores como string). */
export const toAmount = (cents: number) => (cents / 100).toFixed(2);

export type PaymentStatus = "pending" | "approved" | "rejected" | "cancelled" | "refunded";

/** Status da order do Mercado Pago → status da nossa tabela payments. */
export function mapStatus(s?: string | null): PaymentStatus {
  switch (s) {
    case "processed":
      return "approved";
    case "failed":
      return "rejected";
    case "canceled":
    case "cancelled":
    case "expired":
      return "cancelled";
    case "refunded":
    case "charged_back":
      return "refunded";
    default:
      return "pending"; // created, processing, action_required…
  }
}

export type MpOrder = {
  id: string;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  total_paid_amount?: string;
  transactions?: {
    payments?: {
      id?: string;
      status?: string;
      status_detail?: string;
      amount?: string;
      payment_method?: {
        id?: string;
        type?: string;
        installments?: number;
        qr_code?: string;
        qr_code_base64?: string;
        ticket_url?: string;
      };
    }[];
  };
};

/** Dados do Pix que guardamos e mostramos (sem nada sensível). */
export function pixFrom(o: MpOrder) {
  const pm = o.transactions?.payments?.[0]?.payment_method;
  return pm?.qr_code ? { qr_code: pm.qr_code, qr_code_base64: pm.qr_code_base64 ?? null, ticket_url: pm.ticket_url ?? null } : null;
}

/** Resumo da resposta para payments.provider_data (não guarda token de cartão nem dados do pagador). */
export function providerData(o: MpOrder) {
  const p = o.transactions?.payments?.[0];
  return {
    order_status: o.status ?? null,
    order_status_detail: o.status_detail ?? null,
    payment_id: p?.id ?? null,
    payment_status: p?.status ?? null,
    payment_status_detail: p?.status_detail ?? null,
    payment_method: p?.payment_method?.id ?? null,
    installments: p?.payment_method?.installments ?? null,
    pix: pixFrom(o),
  };
}
