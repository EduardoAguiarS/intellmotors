import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";
import { mfaRequired } from "@/lib/mfa";
import { PageHeader } from "@/components/admin/ui";
import { MfaPanel } from "./mfa-panel";

export const metadata = { title: "Verificação em duas etapas" };

export default async function SegurancaPage({ searchParams }: { searchParams: Promise<{ verificar?: string; ativar?: string }> }) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        title="Verificação em duas etapas"
        desc="Além da senha, um código de 6 números do aplicativo autenticador do celular (Google Authenticator, Microsoft Authenticator ou outro)."
      />
      <MfaPanel required={mfaRequired(staff)} reason={sp.verificar ? "verificar" : sp.ativar ? "ativar" : null} />
    </>
  );
}
