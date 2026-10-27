"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function NavLink({ href, children, pill }: { href: string; children: ReactNode; pill?: boolean }) {
  const pathname = usePathname();
  const on = href === "/admin" ? pathname === href : pathname.startsWith(href);

  if (pill) {
    return (
      <Link
        href={href}
        className={`whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] font-medium ${
          on ? "border-blue-600 bg-blue-600 text-white" : "border-[#2a2e37] text-[#c9cdd6]"
        }`}
      >
        {children}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
        on
          ? "bg-blue-600 text-white shadow-[0_8px_20px_-8px_rgba(0,166,237,.8)]"
          : "text-[#aeb4c0] hover:bg-white/5 hover:text-white"
      }`}
    >
      {children}
    </Link>
  );
}
