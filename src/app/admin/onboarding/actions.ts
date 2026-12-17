"use server";

import { revalidatePath } from "next/cache";
import { getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";

/** "Entendi" nas boas-vindas do painel (0077): não mostra mais para esta pessoa. */
export async function finishOnboarding() {
  const staff = await getStaff();
  if (!staff) return;
  await createServiceClient().from("staff_users").update({ onboarded_at: new Date().toISOString() }).eq("user_id", staff.user_id);
  revalidatePath("/admin");
}
