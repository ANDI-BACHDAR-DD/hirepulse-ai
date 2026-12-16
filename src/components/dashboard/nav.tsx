"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [["/dashboard", "Ringkasan"], ["/dashboard/candidates", "Kandidat"], ["/dashboard/jobs", "Lowongan"], ["/dashboard/settings", "Pengaturan"]] as const;

export function DashboardNav() {
  const path = usePathname();
  return (
    <nav aria-label="Dashboard" className="-mx-1 flex w-full gap-1 overflow-x-auto">
      {items.map(([href, label]) => {
        const active = href === "/dashboard" ? path === href : path.startsWith(href);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("border-b-3 border-transparent px-2 py-2.5 font-medium text-muted hover:text-ink", active && "border-brand text-ink")}>{label}</Link>;
      })}
    </nav>
  );
}
