import { randomBytes } from "node:crypto";
import { createServiceClient } from "@/lib/supabase/server";
import { STORE } from "@/lib/store";
import { saveStoreAccess } from "@/lib/staff-stores";

/*
 * Convite de equipe por link (tabela staff_invites, migration 0026).
 * Tudo aqui usa a chave de serviço: só chame depois de conferir quem está pedindo
 * (no painel: permissão staff:write; na página do convite: o próprio token + o e-mail logado).
 */

export const INVITE_DAYS = 7;

export type Invite = {
  id: string;
  email: string;
  display_name: string;
  role_id: string;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  invited_by: string | null;
  created_at: string;
  /** multiloja: true = todas as lojas; false = só store_ids */
  all_stores: boolean;
  store_ids: string[];
  role: { name: string; is_superadmin: boolean } | null;
};

export type InviteState = "valid" | "accepted" | "revoked" | "expired";

const COLUMNS =
  "id, email, display_name, role_id, token, expires_at, accepted_at, revoked_at, invited_by, created_at, all_stores, store_ids, role:roles(name, is_superadmin)";

export const newToken = () => randomBytes(24).toString("hex");
export const newExpiry = () => new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString();

export function inviteState(i: Pick<Invite, "accepted_at" | "revoked_at" | "expires_at">): InviteState {
  if (i.accepted_at) return "accepted";
  if (i.revoked_at) return "revoked";
  if (new Date(i.expires_at) <= new Date()) return "expired";
  return "valid";
}

export const inviteLink = (origin: string, token: string) => `${origin}/convite/${token}`;

/** Convite pelo token do link. Token com formato errado nem consulta o banco. */
export async function findInvite(token: string): Promise<Invite | null> {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const { data } = await createServiceClient().from("staff_invites").select(COLUMNS).eq("token", token).maybeSingle();
  return (data as unknown as Invite) ?? null;
}

/** Convites ainda não aceitos nem cancelados (inclui os vencidos, para o admin poder renovar). */
export async function listOpenInvites(): Promise<Invite[]> {
  const { data } = await createServiceClient()
    .from("staff_invites")
    .select(COLUMNS)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as Invite[];
}

/**
 * Texto pronto para o admin mandar pelo WhatsApp.
 * storeNames: lojas do convite quando não é "todas" (ex.: "Intell Bataguassu").
 */
export function inviteMessage(i: Pick<Invite, "display_name" | "expires_at" | "role">, link: string, storeNames: string[] = []) {
  const first = i.display_name.split(/\s+/)[0];
  const until = new Date(i.expires_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
  const where = storeNames.length ? ` (${storeNames.join(", ")})` : "";
  return `Oi, ${first}! Você foi convidado(a) para a equipe da ${STORE.name}${where}${i.role ? ` como ${i.role.name}` : ""}. Abra este link para criar seu acesso ao painel (vale até ${until}): ${link}`;
}

/**
 * Coloca a pessoa na equipe e marca o convite como usado.
 * Marca o convite PRIMEIRO, com condição (ainda aberto e no prazo): se o link for aberto duas vezes
 * ao mesmo tempo, só uma das tentativas passa.
 */
export async function acceptInvite(invite: Invite, userId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = createServiceClient();
  const now = new Date().toISOString();

  const { data: claimed } = await sb
    .from("staff_invites")
    .update({ accepted_at: now, accepted_by: userId })
    .eq("id", invite.id)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", now)
    .select("id")
    .maybeSingle();
  if (!claimed) return { ok: false, error: "Este convite expirou, foi cancelado ou já foi usado." };

  const { error } = await sb.from("staff_users").upsert(
    { user_id: userId, role_id: invite.role_id, display_name: invite.display_name, active: true, invited_by: invite.invited_by },
    { onConflict: "user_id" }
  );
  // lojas do convite (multiloja); superadmin vê todas de qualquer jeito
  const storeErr = error ? null : await saveStoreAccess(userId, { all: invite.all_stores !== false, ids: invite.store_ids ?? [] });
  if (error || storeErr) {
    // devolve o convite para poder tentar de novo
    await sb.from("staff_invites").update({ accepted_at: null, accepted_by: null }).eq("id", invite.id);
    return { ok: false, error: "Não foi possível liberar o acesso agora. Tente de novo em instantes." };
  }

  await sb.from("audit_log").insert({
    actor: userId,
    action: "staff.invite_accept",
    entity: "staff",
    entity_id: userId,
    data: { email: invite.email, role: invite.role?.name ?? null, invite_id: invite.id },
  });
  return { ok: true };
}
