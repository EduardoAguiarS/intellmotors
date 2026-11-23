import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { exportAccountData } from "@/lib/account-export";

/* "Baixar meus dados" (LGPD · ROADMAP F1): arquivo .json com tudo o que está ligado à conta. */
export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/entrar?next=/conta", request.url));
  const data = await exportAccountData(createServiceClient(), user.id, user.email ?? null);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="meus-dados-intell-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
