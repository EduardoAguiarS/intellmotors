"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { loginHref } from "@/lib/login-next";

/** Link "Entrar" do topo: depois do login, a pessoa volta para a página onde estava (com os filtros). */
export function LoginLink({ className, label, children }: { className?: string; label: string; children: ReactNode }) {
  const path = usePathname();
  const [qs, setQs] = useState("");
  useEffect(() => setQs(window.location.search), [path]);
  return (
    <Link href={loginHref(`${path ?? "/"}${qs}`)} aria-label={label} className={className}>
      {children}
    </Link>
  );
}
