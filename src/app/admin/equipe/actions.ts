"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff, type Staff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { allAuthUsers } from "@/lib/customers";
import { newExpiry, newToken } from "@/lib/invites";
import { MODULES, SPECIAL_PERMS } from "@/lib/permissions";
import type { Json } from "@/lib/supabase/database.types";
import { getStoreScope } from "@/lib/admin-store";
import { readStoreAccess, saveStoreAccess, storeAccessByUser, type StoreAccess } from "@/lib/staff-stores";

const ALL: StoreAccess = { all: true, ids: [] };

/*
 * Equipe e cargos. As tabelas de equipe só aceitam escrita pela chave de serviço;
 * por isso cada ação confere a permissão "staff:write" antes e grava no audit_log.
 */

const PATH = "/admin/equipe";

function go(key: "ok" | "erro", msg: string, extra = ""): never {
  redirect(`${PATH}?${extra ? `${extra}&` : ""}${key}=${encodeURIComponent(msg)}`);
}

async function guard(extra = ""): Promise<Staff> {
  const staff = await getStaff();
  if (!staff || !can(staff, "staff", "write")) go("erro", "Seu cargo não pode alterar a equipe.", extra);
  return staff;
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function audit(actor: string, action: string, entityId: string, data: Json) {
  await createServiceClient().from("audit_log").insert({ actor, action, entity: "staff", entity_id: entityId, data });
}

/** Quantos superadmins ativos sobram se esta mudança acontecer. */
async function superadminsLeft(excludeUserId: string) {
  const sb = createServiceClient();
  const { data } = await sb.from("staff_users").select("user_id, active, role:roles(is_superadmin)").eq("active", true);
  return ((data ?? []) as unknown as { user_id: string; role: { is_superadmin: boolean } | null }[]).filter(
    (s) => s.user_id !== excludeUserId && s.role?.is_superadmin
  ).length;
}

async function roleById(id: string) {
  const { data } = await createServiceClient().from("roles").select("id, name, is_superadmin").eq("id", id).maybeSingle();
  return data;
}

/* ---------- pessoas ---------- */

/**
 * Adiciona alguém à equipe.
 * - Já tem conta na loja (e-mail ou Google): entra na hora.
 * - Ainda não tem: gera um convite com link único (7 dias) para mandar pelo WhatsApp.
 */
export async function addMember(fd: FormData) {
  const me = await guard();
  const email = text(fd, "email").toLowerCase();
  const roleId = text(fd, "role_id");
  const name = text(fd, "display_name").slice(0, 60);
  if (!/^\S+@\S+\.\S+$/.test(email)) go("erro", "Informe um e-mail válido.");
  if (!name) go("erro", "Informe o nome que vai aparecer no painel.");

  const role = await roleById(roleId);
  if (!role) go("erro", "Escolha um cargo.");
  if (role.is_superadmin && !me.role.is_superadmin) go("erro", "Só um superadmin pode dar acesso total.");

  // lojas (multiloja): superadmin vê todas sempre
  const read = readStoreAccess(fd, await getStoreScope(me.user_id));
  if ("error" in read) go("erro", read.error);
  const access = role.is_superadmin ? ALL : read;

  const user = (await allAuthUsers()).find((u) => u.email?.toLowerCase() === email);
  if (!user) {
    const inviteId = await createInvite(me, email, name, role.id, access);
    await audit(me.user_id, "staff.invite", inviteId, { email, role: role.name, name, all_stores: access.all, store_ids: access.ids });
    revalidatePath(PATH);
    go("ok", `${email} ainda não tem conta. Criamos um convite: mande o link abaixo pelo WhatsApp.`, `convite=${inviteId}`);
  }

  const sb = createServiceClient();
  const { error } = await sb
    .from("staff_users")
    .upsert({ user_id: user.id, role_id: role.id, display_name: name, active: true, invited_by: me.user_id }, { onConflict: "user_id" });
  if (error) go("erro", error.message);
  const storeErr = await saveStoreAccess(user.id, access);
  if (storeErr) go("erro", `Entrou na equipe, mas as lojas não foram salvas: ${storeErr}`);

  await audit(me.user_id, "staff.add", user.id, { email, role: role.name, name, all_stores: access.all, store_ids: access.ids });
  revalidatePath(PATH);
  go("ok", `${name} entrou na equipe como ${role.name}. No próximo acesso, o painel já aparece para essa pessoa.`);
}

export async function updateMember(userId: string, fd: FormData) {
  const me = await guard();
  const sb = createServiceClient();
  const { data: cur } = await sb.from("staff_users").select("user_id, role_id, active, all_stores, role:roles(is_superadmin)").eq("user_id", userId).maybeSingle();
  if (!cur) go("erro", "Pessoa não encontrada na equipe.");

  const role = await roleById(text(fd, "role_id"));
  if (!role) go("erro", "Escolha um cargo.");
  const active = fd.get("active") === "on";
  const name = text(fd, "display_name").slice(0, 60) || null;
  const wasSuper = !!(cur.role as unknown as { is_superadmin: boolean } | null)?.is_superadmin;

  if (userId === me.user_id && !active) go("erro", "Você não pode desativar a si mesmo.");
  if ((role.is_superadmin || wasSuper) && !me.role.is_superadmin) go("erro", "Só um superadmin pode mudar o acesso de um superadmin.");
  if (wasSuper && (!role.is_superadmin || !active) && (await superadminsLeft(userId)) === 0)
    go("erro", "A loja precisa de pelo menos um superadmin ativo.");

  // lojas (multiloja): só quando o campo aparece no formulário (mais de uma loja)
  let access: StoreAccess | null = null;
  if (fd.has("store_access")) {
    const scope = await getStoreScope(me.user_id);
    const read = readStoreAccess(fd, scope);
    if ("error" in read) go("erro", read.error);
    access = role.is_superadmin ? ALL : read;
    if (!scope.canAll && !role.is_superadmin) {
      // quem vê só algumas lojas não mexe em quem vê todas, e preserva as lojas que ele mesmo não vê
      if (cur.all_stores) go("erro", "Só quem vê todas as lojas pode mudar as lojas de quem vê todas.");
      const hidden = ((await storeAccessByUser()).get(userId) ?? []).filter((id) => !scope.stores.some((s) => s.id === id));
      access = { all: false, ids: [...new Set([...access.ids, ...hidden])] };
    }
  }

  const { error } = await sb.from("staff_users").update({ role_id: role.id, active, display_name: name }).eq("user_id", userId);
  if (error) go("erro", error.message);
  if (access) {
    const storeErr = await saveStoreAccess(userId, access);
    if (storeErr) go("erro", `Cargo salvo, mas as lojas não: ${storeErr}`);
  }

  await audit(me.user_id, "staff.update", userId, {
    role: role.name, active, name, ...(access ? { all_stores: access.all, store_ids: access.ids } : {}),
  });
  revalidatePath(PATH);
  go("ok", "Alterações salvas.");
}

export async function removeMember(userId: string) {
  const me = await guard();
  if (userId === me.user_id) go("erro", "Você não pode tirar a si mesmo da equipe.");
  const sb = createServiceClient();
  const { data: cur } = await sb.from("staff_users").select("display_name, role:roles(is_superadmin)").eq("user_id", userId).maybeSingle();
  if (!cur) go("erro", "Pessoa não encontrada na equipe.");
  const isSuper = !!(cur.role as unknown as { is_superadmin: boolean } | null)?.is_superadmin;
  if (isSuper && !me.role.is_superadmin) go("erro", "Só um superadmin pode tirar outro superadmin.");
  if (isSuper && (await superadminsLeft(userId)) === 0) go("erro", "A loja precisa de pelo menos um superadmin ativo.");

  const { error } = await sb.from("staff_users").delete().eq("user_id", userId);
  if (error) go("erro", error.code === "23503" ? "Essa pessoa tem registros ligados a ela; desative em vez de remover." : error.message);

  await audit(me.user_id, "staff.remove", userId, { name: cur.display_name });
  revalidatePath(PATH);
  go("ok", `${cur.display_name ?? "Pessoa"} saiu da equipe. A conta de cliente continua existindo.`);
}

/* ---------- convites ---------- */

async function createInvite(me: Staff, email: string, name: string, roleId: string, access: StoreAccess) {
  const sb = createServiceClient();
  // um convite em aberto por e-mail: o novo substitui o anterior
  await sb.from("staff_invites").update({ revoked_at: new Date().toISOString() }).eq("email", email).is("accepted_at", null).is("revoked_at", null);
  const { data, error } = await sb
    .from("staff_invites")
    .insert({
      email, display_name: name, role_id: roleId, invited_by: me.user_id, token: newToken(), expires_at: newExpiry(),
      all_stores: access.all, store_ids: access.ids,
    })
    .select("id")
    .single();
  if (error || !data) go("erro", `Não foi possível criar o convite: ${error?.message ?? "erro desconhecido"}`);
  return data.id;
}

async function openInvite(inviteId: string) {
  const { data } = await createServiceClient()
    .from("staff_invites")
    .select("id, email, display_name, accepted_at, revoked_at, role:roles(name, is_superadmin)")
    .eq("id", inviteId)
    .maybeSingle();
  if (!data || data.accepted_at || data.revoked_at) go("erro", "Este convite já foi usado ou cancelado.");
  return data as unknown as { id: string; email: string; display_name: string; role: { name: string; is_superadmin: boolean } | null };
}

/** Link novo (o anterior para de funcionar) e mais 7 dias de prazo. */
export async function renewInvite(inviteId: string) {
  const me = await guard();
  const inv = await openInvite(inviteId);
  if (inv.role?.is_superadmin && !me.role.is_superadmin) go("erro", "Só um superadmin pode mexer em convite de superadmin.");
  const { error } = await createServiceClient()
    .from("staff_invites")
    .update({ token: newToken(), expires_at: newExpiry() })
    .eq("id", inviteId);
  if (error) go("erro", error.message);
  await audit(me.user_id, "staff.invite_renew", inviteId, { email: inv.email });
  revalidatePath(PATH);
  go("ok", `Link novo gerado para ${inv.display_name}. O link anterior não funciona mais.`, `convite=${inviteId}`);
}

export async function revokeInvite(inviteId: string) {
  const me = await guard();
  const inv = await openInvite(inviteId);
  if (inv.role?.is_superadmin && !me.role.is_superadmin) go("erro", "Só um superadmin pode mexer em convite de superadmin.");
  const { error } = await createServiceClient()
    .from("staff_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId);
  if (error) go("erro", error.message);
  await audit(me.user_id, "staff.invite_revoke", inviteId, { email: inv.email });
  revalidatePath(PATH);
  go("ok", `Convite de ${inv.display_name} cancelado. O link não funciona mais.`);
}

/* ---------- cargos ---------- */

export async function saveRole(roleId: string | null, fd: FormData) {
  const extra = roleId ? `cargo=${roleId}` : "cargo=novo";
  const me = await guard(extra);
  const name = text(fd, "name").slice(0, 40);
  if (!name) go("erro", "Dê um nome ao cargo (ex.: Vendedor, Técnico).", extra);

  const sb = createServiceClient();
  if (roleId) {
    const role = await roleById(roleId);
    if (!role) go("erro", "Cargo não encontrado.");
    if (role.is_superadmin) go("erro", "O cargo Superadmin tem acesso total e não pode ser editado.", extra);
  }

  let id = roleId;
  if (id) {
    const { error } = await sb.from("roles").update({ name }).eq("id", id);
    if (error) go("erro", error.code === "23505" ? "Já existe um cargo com esse nome." : error.message, extra);
  } else {
    const { data, error } = await sb.from("roles").insert({ name, is_superadmin: false }).select("id").single();
    if (error || !data) go("erro", error?.code === "23505" ? "Já existe um cargo com esse nome." : error?.message ?? "Erro ao criar.", extra);
    id = data.id;
  }

  // permissões: "write" inclui "read"
  const rows: { role_id: string; module: string; action: string }[] = [];
  for (const m of MODULES) {
    const level = text(fd, `perm_${m.id}`);
    if (level === "read" || level === "write") rows.push({ role_id: id!, module: m.id, action: "read" });
    if (level === "write") rows.push({ role_id: id!, module: m.id, action: "write" });
    // permissões especiais (0066): só com a área ligada
    if (level === "read" || level === "write")
      for (const sp of SPECIAL_PERMS.filter((x) => x.module === m.id))
        if (fd.get(`sp_${m.id}_${sp.action}`) === "on") rows.push({ role_id: id!, module: m.id, action: sp.action });
  }
  await sb.from("role_permissions").delete().eq("role_id", id!);
  if (rows.length) {
    const { error } = await sb.from("role_permissions").insert(rows);
    if (error) go("erro", error.message, `cargo=${id}`);
  }

  await audit(me.user_id, roleId ? "role.update" : "role.create", id!, { name, permissions: rows.map((r) => `${r.module}:${r.action}`) });
  revalidatePath("/admin", "layout");
  go("ok", `Cargo ${name} salvo. Vale a partir do próximo clique de quem tem esse cargo.`, `cargo=${id}`);
}

export async function deleteRole(roleId: string) {
  const me = await guard(`cargo=${roleId}`);
  const role = await roleById(roleId);
  if (!role) go("erro", "Cargo não encontrado.");
  if (role.is_superadmin) go("erro", "O cargo Superadmin não pode ser excluído.");
  const sb = createServiceClient();
  const { count } = await sb.from("staff_users").select("*", { count: "exact", head: true }).eq("role_id", roleId);
  if (count) go("erro", `Há ${count} pessoa(s) com esse cargo. Mude o cargo delas antes de excluir.`, `cargo=${roleId}`);

  const { error } = await sb.from("roles").delete().eq("id", roleId);
  if (error) go("erro", error.message, `cargo=${roleId}`);
  await audit(me.user_id, "role.delete", roleId, { name: role.name });
  revalidatePath(PATH);
  go("ok", `Cargo ${role.name} excluído.`);
}
