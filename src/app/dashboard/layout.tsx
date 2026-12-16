import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "@/app/auth/actions";
import { DashboardNav } from "@/components/dashboard/nav";
import { ResetDemo, WorkspaceSwitcher } from "@/components/dashboard/workspace";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { requireWorkspace } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Ringkasan", template: "%s | HirePulse AI" }, robots: { index: false } };

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { workspace, workspaces } = await requireWorkspace();
  return (
    <div className="min-h-dvh">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 pt-3 sm:px-6">
          <Logo href="/dashboard" />
          <WorkspaceSwitcher current={workspace.id} workspaces={workspaces.map(({ id, name }) => ({ id, name }))} />
          <div className="-mr-3.5 ml-auto flex items-center">
            <Button asChild variant="ghost" size="sm"><Link href={`/jobs/${workspace.slug}`}>Halaman karier</Link></Button>
            <form action={logout}><Button variant="ghost" size="sm">Keluar</Button></form>
          </div>
          <DashboardNav />
        </div>
      </header>
      {workspace.isDemo && (
        <div className="bg-mist">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 text-sm sm:px-6">
            <p>Ruang kerja demo dipakai bersama pengunjung lain. Semua kandidat di sini fiktif, dan isinya kembali ke awal secara berkala.</p>
            <ResetDemo />
          </div>
        </div>
      )}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
