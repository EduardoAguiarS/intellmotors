import type { Staff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { AdminTour } from "./admin-tour";

/** Decide se o tour da equipe começa sozinho: só no Painel, para quem ainda não terminou (staff_users.onboarded_at). */
export async function AdminTourGate({ staff, pathname }: { staff: Staff; pathname: string }) {
  let autoStart = false;
  if (pathname === "/admin") {
    const { data } = await createServiceClient().from("staff_users").select("onboarded_at").eq("user_id", staff.user_id).maybeSingle();
    autoStart = !!data && !data.onboarded_at;
  }
  return <AdminTour autoStart={autoStart} superadmin={staff.role.is_superadmin} />;
}
