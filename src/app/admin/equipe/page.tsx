import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { allAuthUsers } from "@/lib/customers";
import { inviteLink, inviteMessage, inviteState, listOpenInvites } from "@/lib/invites";
import { currentOrigin } from "@/lib/origin";
import { LEVELS, MODULES, SPECIAL_PERMS, hasSpecial, levelOf } from "@/lib/permissions";
import { waShare } from "@/lib/store";
import { Card, Chip, Field, Flash, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { CopyButton } from "@/components/admin/copy-button";
import { addMember, deleteRole, removeMember, renewInvite, revokeInvite, saveRole, updateMember } from "./actions";
import { getStoreScope } from "@/lib/admin-store";
import { storeAccessByUser } from "@/lib/staff-stores";
import { StoreAccessPicker } from "@/components/admin/store-access-picker";
import { ChangeHistory } from "@/components/admin/authorship";

export const metadata = { title: "Equipe e cargos" };

type Role = { id: string; name: string; is_superadmin: boolean; role_permissions: { module: string; action: string }[] };
type Member = {
  user_id: string;
  display_name: string | null;
  active: boolean | null;
  all_stores: boolean;
  created_at: string | null;
  role: { id: string; name: string; is_superadmin: boolean } | null;
};

export default async function EquipePage({
  searchParams,
}: {
  searchParams: Promise<{ cargo?: string; convite?: string; ok?: string; erro?: string }>;
}) {
  const me = await requirePermission("staff", "read");
  const canWrite = can(me, "staff", "write");
  const { cargo, convite, ok, erro } = await searchParams;

  const sb = createServiceClient();
  const [{ data: memberRows }, { data: roleRows }, users, invites, origin, scope, { data: storeRows }, accessOf] = await Promise.all([
    sb.from("staff_users").select("user_id, display_name, active, all_stores, created_at, role:roles(id, name, is_superadmin)").order("created_at"),
    sb.from("roles").select("id, name, is_superadmin, role_permissions(module, action)").order("created_at"),
    allAuthUsers(),
    listOpenInvites(),
    currentOrigin(),
    getStoreScope(me.user_id),
    sb.from("stores").select("id, name").order("sort_order").order("name"),
    storeAccessByUser(),
  ]);
  // multiloja: campo "Lojas" só aparece com mais de uma loja cadastrada
  const multiStores = (storeRows ?? []).length > 1;
  const storeName = new Map((storeRows ?? []).map((s) => [s.id, s.name]));
  const namesOf = (ids: string[]) => ids.map((id) => storeName.get(id)).filter((n): n is string => !!n);
  const storesLabel = (all: boolean, ids: string[], superadmin = false) =>
    superadmin ? "Todas as lojas (superadmin)" : all ? "Todas as lojas" : namesOf(ids).join(", ") || "Nenhuma loja";
  const members = (memberRows ?? []) as unknown as Member[];
  const roles = ((roleRows ?? []) as unknown as Role[]).sort((a, b) => Number(b.is_superadmin) - Number(a.is_superadmin));
  const emailOf = new Map(users.map((u) => [u.id, u.email ?? ""]));
  const membersOf = (roleId: string) => members.filter((m) => m.role?.id === roleId).length;
  const editing = cargo === "novo" ? "novo" : roles.find((r) => r.id === cargo) ?? null;
  const assignable = roles.filter((r) => !r.is_superadmin || me.role.is_superadmin);

  const until = (iso: string) =>
    new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

  // histórico (autoria): nome legível de cada registro (pessoa, cargo, permissão, loja de alguém)
  const personName = (id: string) => members.find((m) => m.user_id === id)?.display_name || emailOf.get(id) || "pessoa removida";
  const historyLabels: Record<string, string> = {};
  for (const m of members) historyLabels[m.user_id] = personName(m.user_id);
  for (const r of roles) {
    historyLabels[r.id] = `Cargo ${r.name}`;
    for (const mod of MODULES) {
      historyLabels[`${r.id}:${mod.id}:read`] = `Cargo ${r.name} · ${mod.label} (ver)`;
      historyLabels[`${r.id}:${mod.id}:write`] = `Cargo ${r.name} · ${mod.label} (editar)`;
      for (const sp of SPECIAL_PERMS.filter((x) => x.module === mod.id))
        historyLabels[`${r.id}:${mod.id}:${sp.action}`] = `Cargo ${r.name} · ${sp.label}`;
    }
  }
  for (const m of members)
    for (const s of storeRows ?? []) historyLabels[`${m.user_id}:${s.id}`] = `${personName(m.user_id)} · loja ${s.name}`;
  for (const i of invites) historyLabels[i.id] = `Convite de ${i.display_name}`;

  return (
    <>
      <PageHeader title="Equipe e cargos" desc="Quem acessa o painel e o que cada cargo pode ver e editar." />
      <Flash ok={ok} erro={erro} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-5">
        {/* CONVITES PENDENTES */}
        {invites.length > 0 && (
          <Card>
            <h2 className="font-display px-5 pt-5 text-[15px] font-semibold">Convites pendentes ({invites.length})</h2>
            <p className="px-5 text-xs text-muted">A pessoa abre o link, cria a senha (ou entra com o Google) e já cai no painel. Cada link vale 7 dias e uma vez só.</p>
            <ul className="mt-2">
              {invites.map((i) => {
                const state = inviteState(i);
                const expired = state === "expired";
                const link = inviteLink(origin, i.token);
                const msg = inviteMessage(i, link, i.all_stores ? [] : namesOf(i.store_ids));
                const locked = !canWrite || (!!i.role?.is_superadmin && !me.role.is_superadmin);
                const justCreated = convite === i.id;
                return (
                  <li key={i.id} className={`border-t border-line-2 px-5 py-4 ${justCreated ? "bg-brand-50" : ""}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <b>{i.display_name}</b>
                        <span className="text-xs text-muted"> · {i.role?.name ?? "cargo removido"}</span>
                        <span className="block truncate text-xs text-muted">{i.email}</span>
                        {multiStores && (
                          <span className="block truncate text-xs font-medium text-ink-2">
                            🏬 {storesLabel(i.all_stores, i.store_ids, !!i.role?.is_superadmin)}
                          </span>
                        )}
                      </div>
                      <Chip tone={expired ? "bad" : "warn"}>{expired ? "link vencido" : `vale até ${until(i.expires_at)}`}</Chip>
                    </div>

                    {!locked && !expired && (
                      <>
                        {justCreated && (
                          <p className="mt-3 rounded-xl bg-white px-3.5 py-2.5 text-[13px] text-ink-2 [overflow-wrap:anywhere]">{msg}</p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          <a
                            href={waShare(msg)}
                            target="_blank"
                            rel="noopener"
                            className="rounded-full bg-[#25D366] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#1DA851]"
                          >
                            Mandar no WhatsApp
                          </a>
                          <CopyButton text={link} label="Copiar link" className={btn("default", "sm")} />
                        </div>
                      </>
                    )}

                    {!locked && (
                      <div className="mt-2 flex flex-wrap gap-4">
                        <form action={renewInvite.bind(null, i.id)}>
                          <SubmitButton pendingText="…" className="text-[12.5px] font-medium text-brand-700 hover:underline">
                            {expired ? "Gerar link novo (+7 dias)" : "Gerar link novo"}
                          </SubmitButton>
                        </form>
                        <form action={revokeInvite.bind(null, i.id)}>
                          <SubmitButton
                            pendingText="…"
                            className="-my-2 inline-block py-2 text-[12.5px] font-medium text-red hover:underline"
                            confirm={{
                              title: `Cancelar o convite de ${i.display_name}?`,
                              message: "O link para de funcionar na hora.",
                              tone: "danger",
                              confirmText: "Cancelar convite",
                              cancelText: "Voltar",
                            }}
                          >
                            Cancelar convite
                          </SubmitButton>
                        </form>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {/* EQUIPE */}
        <Card>
          <h2 className="font-display px-5 pt-5 text-[15px] font-semibold">Pessoas com acesso ({members.filter((m) => m.active).length})</h2>
          <ul className="mt-2">
            {members.map((m) => {
              const isMe = m.user_id === me.user_id;
              const locked = !canWrite || (!!m.role?.is_superadmin && !me.role.is_superadmin);
              return (
                <li key={m.user_id} className={`border-t border-line-2 px-5 py-4 ${m.active ? "" : "bg-bg/60"}`}>
                  <form action={updateMember.bind(null, m.user_id)}>
                    {/* campos na mesma linha, alinhados pelo centro; o e-mail fica numa linha própria embaixo */}
                    <fieldset disabled={locked} className="grid items-center gap-3 sm:grid-cols-[1.2fr_1fr_auto_auto]">
                      <input
                        name="display_name"
                        defaultValue={m.display_name ?? ""}
                        placeholder="Nome"
                        aria-label="Nome no painel"
                        className={`${inputCls} font-semibold`}
                      />
                      <select name="role_id" defaultValue={m.role?.id} aria-label="Cargo" className={inputCls}>
                        {roles.map((r) => (
                          <option key={r.id} value={r.id} disabled={r.is_superadmin && !me.role.is_superadmin}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                      <Toggle name="active" defaultChecked={m.active !== false} label="Ativo" />
                      {!locked && <SubmitButton className={btn("default", "sm")}>Salvar</SubmitButton>}
                    </fieldset>
                    <span className="mt-1.5 block truncate text-xs text-muted">
                      {emailOf.get(m.user_id)}
                      {isMe && " · você"}
                    </span>

                    {/* lojas da pessoa (multiloja): toca na etiqueta para mudar; salva no mesmo "Salvar" */}
                    {multiStores &&
                      (m.role?.is_superadmin || locked || (!scope.canAll && m.all_stores) ? (
                        <span className="mt-2 inline-flex max-w-full items-center gap-1 truncate rounded-full bg-bg px-3 py-1 text-xs font-medium text-ink-2">
                          🏬 {storesLabel(m.all_stores, accessOf.get(m.user_id) ?? [], !!m.role?.is_superadmin)}
                        </span>
                      ) : (
                        <details className="group mt-2">
                          <summary className="inline-flex max-w-full cursor-pointer list-none items-center gap-1.5 truncate rounded-full bg-bg px-3 py-1 text-xs font-medium text-ink-2 hover:bg-line-2 [&::-webkit-details-marker]:hidden">
                            🏬 {storesLabel(m.all_stores, accessOf.get(m.user_id) ?? [])}
                            <span aria-hidden className="text-[9px] text-muted transition-transform group-open:rotate-180">▼</span>
                          </summary>
                          <div className="mt-2 max-w-md rounded-2xl bg-bg/70 p-3">
                            <StoreAccessPicker
                              stores={scope.stores}
                              defaultAll={m.all_stores}
                              defaultIds={accessOf.get(m.user_id) ?? []}
                              canAll={scope.canAll}
                            />
                            <p className="mt-2 text-xs text-muted">Depois de escolher, toque em <b>Salvar</b> na linha da pessoa.</p>
                          </div>
                        </details>
                      ))}
                  </form>
                  {!locked && !isMe && (
                    <form action={removeMember.bind(null, m.user_id)} className="mt-2">
                      <SubmitButton
                        pendingText="…"
                        className="-my-2 inline-block py-2 text-[12.5px] font-medium text-red hover:underline"
                        confirm={{
                          title: `Tirar ${m.display_name ?? "esta pessoa"} da equipe?`,
                          message: "Ela perde o acesso ao painel na hora. A conta de cliente continua existindo.",
                          tone: "danger",
                          confirmText: "Tirar da equipe",
                          cancelText: "Voltar",
                        }}
                      >
                        Tirar da equipe
                      </SubmitButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
        </div>

        {/* ADICIONAR */}
        {canWrite && (
          <Card className="p-6 xl:sticky xl:top-6">
            <form action={addMember}>
              <Section first title="Adicionar pessoa" desc="Se a pessoa já tem conta na loja, entra na hora. Se não tem, o painel gera um link de convite para mandar pelo WhatsApp.">
                <Field label="E-mail" required>
                  <input name="email" type="email" required placeholder="nome@email.com" className={inputCls} />
                </Field>
                <Field label="Nome no painel" required>
                  <input name="display_name" required placeholder="Ex.: Maria (vendas)" className={inputCls} />
                </Field>
                <Field label="Cargo" required>
                  <select name="role_id" required defaultValue="" className={inputCls}>
                    <option value="" disabled>Escolha…</option>
                    {assignable.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </Field>
                {multiStores && (
                  <Field label="Lojas" required hint="Superadmin vê todas as lojas, independentemente desta escolha.">
                    <StoreAccessPicker stores={scope.stores} defaultAll={scope.canAll} defaultIds={[]} canAll={scope.canAll} />
                  </Field>
                )}
              </Section>
              <SubmitButton className={`${btn("primary")} mt-5 w-full`}>Adicionar à equipe</SubmitButton>
            </form>
          </Card>
        )}
      </div>

      {/* CARGOS */}
      <h2 id="cargos" className="font-display mb-1 mt-10 scroll-mt-6 text-lg font-semibold">Cargos</h2>
      <p className="mb-4 text-sm text-muted">Cada cargo define o que a pessoa vê e edita. Superadmin tem acesso total, sempre.</p>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_1.2fr]">
        <Card>
          <ul>
            {roles.map((r, i) => {
              const areas = MODULES.filter((m) => levelOf(r.role_permissions, m.id) !== "none");
              return (
                <li key={r.id} className={`${i > 0 ? "border-t border-line-2" : ""} ${editing !== "novo" && editing?.id === r.id ? "bg-brand-50" : ""}`}>
                  <Link href={`/admin/equipe?cargo=${r.id}#formulario`} className="flex items-center gap-3 px-5 py-4 transition hover:bg-bg/60">
                    <div className="min-w-0 flex-1">
                      <b>{r.name}</b>
                      <span className="block truncate text-xs text-muted">
                        {r.is_superadmin ? "Acesso total" : areas.length ? areas.map((a) => a.label).join(", ") : "Nenhuma área"}
                      </span>
                    </div>
                    <Chip tone={r.is_superadmin ? "dark" : "neutral"}>
                      {membersOf(r.id)} pessoa{membersOf(r.id) === 1 ? "" : "s"}
                    </Chip>
                  </Link>
                </li>
              );
            })}
          </ul>
          {canWrite && (
            <div className="border-t border-line-2 p-4">
              <Link href="/admin/equipe?cargo=novo#formulario" className={btn("soft", "sm")}>+ Novo cargo</Link>
            </div>
          )}
        </Card>

        {/* #formulario: no celular o editor fica abaixo da lista; tocar no cargo rola até ele */}
        <Card id="formulario" className={`scroll-mt-24 p-6 ${editing ? "" : "hidden xl:block"}`}>
          {!editing ? (
            <p className="py-10 text-center text-sm text-muted">Escolha um cargo na lista para ver ou editar as permissões.</p>
          ) : editing !== "novo" && editing.is_superadmin ? (
            <Section first title={editing.name} desc="Acesso total a todas as áreas, inclusive equipe e configurações. Não pode ser editado nem excluído.">
              <p className="mt-4 rounded-xl bg-bg px-4 py-3 text-sm text-muted">🔒 Dê esse cargo só para quem administra a loja.</p>
            </Section>
          ) : (
            <form action={saveRole.bind(null, editing === "novo" ? null : editing.id)} key={editing === "novo" ? "novo" : editing.id}>
              <fieldset disabled={!canWrite}>
                <Section first title={editing === "novo" ? "Novo cargo" : `Editar ${editing.name}`}>
                  <Field label="Nome do cargo" required>
                    <input name="name" required defaultValue={editing === "novo" ? "" : editing.name} placeholder="Ex.: Técnico" className={inputCls} />
                  </Field>
                </Section>
                <Section title="Permissões" desc="As caixinhas extras só valem com a área em “Só ver” ou “Ver e editar”.">
                  <div className="mt-3 divide-y divide-line-2 rounded-2xl border border-line-2">
                    {MODULES.map((m) => {
                      const cur = editing === "novo" ? "none" : levelOf(editing.role_permissions, m.id);
                      return (
                        <div key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          {/* largura mínima: no celular o seletor de nível desce para a linha de baixo em vez de espremer o texto */}
                          <div className="min-w-[12rem] flex-1">
                            <b className="text-[14px]">{m.label}</b>
                            <span className="block text-xs text-muted">{m.hint}</span>
                            {SPECIAL_PERMS.filter((sp) => sp.module === m.id).map((sp) => (
                              <label key={sp.action} className="mt-2 flex cursor-pointer items-start gap-2 text-[12.5px]">
                                <input
                                  type="checkbox"
                                  name={`sp_${m.id}_${sp.action}`}
                                  defaultChecked={editing !== "novo" && hasSpecial(editing.role_permissions, m.id, sp.action)}
                                  className="mt-0.5 h-4 w-4 shrink-0"
                                />
                                <span>
                                  <span className="font-medium text-ink">{sp.label}</span>
                                  <span className="block text-xs text-muted">{sp.hint}</span>
                                </span>
                              </label>
                            ))}
                          </div>
                          <div className="flex rounded-full bg-bg p-0.5">
                            {LEVELS.map((l) => (
                              <label
                                key={l.id}
                                className="cursor-pointer rounded-full px-3 py-1.5 text-[12px] font-medium text-muted transition has-[:checked]:bg-white has-[:checked]:text-ink has-[:checked]:shadow-sm"
                              >
                                <input type="radio" name={`perm_${m.id}`} value={l.id} defaultChecked={cur === l.id} className="sr-only" />
                                {l.label}
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Section>
                {canWrite && (
                  <div className="mt-6 flex flex-wrap gap-2">
                    <SubmitButton className={btn("primary")}>{editing === "novo" ? "Criar cargo" : "Salvar cargo"}</SubmitButton>
                    <Link href="/admin/equipe#cargos" className={btn("ghost")}>Fechar</Link>
                  </div>
                )}
              </fieldset>
            </form>
          )}
          {canWrite && editing && editing !== "novo" && !editing.is_superadmin && (
            <form action={deleteRole.bind(null, editing.id)} className="mt-4 border-t border-line-2 pt-4">
              <SubmitButton className={btn("danger", "sm")} confirm={`Excluir o cargo ${editing.name}?`}>
                Excluir cargo
              </SubmitButton>
            </form>
          )}
        </Card>
      </div>

      {/* autoria: quem mudou equipe, cargos, permissões e lojas de cada pessoa */}
      <Card className="mt-5 p-5 sm:p-6">
        <ChangeHistory
          sources={[
            { table: "staff_users", keys: null },
            { table: "staff_store_access", keys: null },
            { table: "roles", keys: null },
            { table: "role_permissions", keys: null },
            { table: "staff_invites", keys: null },
          ]}
          labels={historyLabels}
          limit={50}
          title="Histórico da equipe e dos cargos"
        />
      </Card>
    </>
  );
}
