import type { Metadata } from "next";
import { AddMemberForm, NewWorkspaceForm, RemoveMember, RenameForm } from "@/components/dashboard/workspace";
import { requireWorkspace } from "@/lib/auth";
import { listMembers } from "@/lib/queries";

export const metadata: Metadata = { title: "Pengaturan" };

export default async function SettingsPage() {
  const { user, workspace } = await requireWorkspace();
  const people = await listMembers(user.id, workspace.id);
  const canManage = workspace.role === "OWNER" && !workspace.isDemo;
  return (
    <div className="max-w-3xl space-y-12">
      <section className="space-y-5">
        <h1 className="text-3xl font-semibold">Pengaturan</h1>
        {canManage ? <RenameForm name={workspace.name} /> : <p className="text-muted">{workspace.isDemo ? "Pengaturan ruang kerja demo dikunci supaya pengunjung lain tetap bisa memakainya." : "Hanya pemilik yang bisa mengubah nama ruang kerja dan anggotanya."}</p>}
      </section>
      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">Anggota</h2>
        <ul className="border-t">
          {people.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3"><div><p className="font-semibold">{p.name}</p><p className="text-sm text-muted">{p.email}</p></div><div className="flex items-center gap-3"><span className="text-muted">{p.role === "OWNER" ? "Pemilik" : "Admin"}</span>{canManage && p.role === "ADMIN" && <RemoveMember id={p.id} name={p.name} />}</div></li>)}
        </ul>
        {canManage && <AddMemberForm />}
      </section>
      {!workspace.isDemo && <section className="space-y-5"><h2 className="text-2xl font-semibold">Ruang kerja lain</h2><NewWorkspaceForm /></section>}
    </div>
  );
}
