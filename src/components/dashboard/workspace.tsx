"use client";

import { useState, useTransition } from "react";
import { useActionState } from "react";
import { addMember, createWorkspace, removeMember, renameWorkspace, resetDemoWorkspace, switchWorkspace } from "@/app/dashboard/actions";
import type { FormState } from "@/app/auth/actions";
import { Button } from "../ui/button";
import { Confirm } from "../ui/confirm";
import { Field, FormMessage, Input } from "../ui/field";
import { SubmitButton } from "../ui/submit-button";

export function WorkspaceSwitcher({ current, workspaces }: { current: string; workspaces: { id: string; name: string }[] }) {
  if (workspaces.length < 2) return <span className="font-medium text-muted">{workspaces[0]?.name}</span>;
  return (
    <form action={switchWorkspace}>
      <label className="sr-only" htmlFor="workspace">Ruang kerja</label>
      <select id="workspace" name="workspace" defaultValue={current} onChange={(e) => e.currentTarget.form?.requestSubmit()} className="h-9 rounded-lg border px-2 font-medium">
        {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
    </form>
  );
}

export function ResetDemo() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const reset = () => start(async () => {
    const result = await resetDemoWorkspace();
    setError(result.ok ? "" : result.message);
  });
  return (
    <span className="flex items-center gap-3">
      {error && <span role="alert" className="text-brand">{error}</span>}
      <Confirm
        trigger={<Button variant="link" size="inline" className="text-sm" disabled={pending}>{pending ? "Mengembalikan data" : "Kembalikan data demo"}</Button>}
        title="Kembalikan data demo?" description="Semua perubahan di ruang kerja demo dihapus, termasuk lamaran yang dikirim pengunjung lain." action="Kembalikan" onConfirm={reset}
      />
    </span>
  );
}

function SettingForm({ action, id, label, hint, value, button, pendingText, type = "text" }: { action: (s: FormState, f: FormData) => Promise<FormState>; id: string; label: string; hint?: string; value?: string; button: string; pendingText: string; type?: string }) {
  const [state, submit] = useActionState(action, {} as FormState);
  return (
    <form action={submit} className="max-w-lg space-y-3">
      <Field id={id} label={label} {...(hint && { hint })}>{(p) => <Input type={type} defaultValue={value} required {...p} />}</Field>
      <FormMessage>{state.error}</FormMessage>
      <FormMessage tone="success">{state.success}</FormMessage>
      <SubmitButton variant="outline" pendingText={pendingText}>{button}</SubmitButton>
    </form>
  );
}
export const RenameForm = ({ name }: { name: string }) => <SettingForm action={renameWorkspace} id="workspaceName" label="Nama ruang kerja" value={name} button="Simpan nama" pendingText="Menyimpan" />;
export const AddMemberForm = () => <SettingForm action={addMember} type="email" id="memberEmail" label="Email anggota baru" hint="Orangnya harus sudah punya akun HirePulse. Admin bisa mengelola lowongan dan kandidat, tetapi tidak bisa mengatur anggota." button="Tambah anggota" pendingText="Menambahkan" />;
export const NewWorkspaceForm = () => <SettingForm action={createWorkspace} id="newWorkspace" label="Nama ruang kerja baru" hint="Data setiap ruang kerja terpisah sepenuhnya." button="Buat ruang kerja" pendingText="Membuat" />;

export function RemoveMember({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <Confirm trigger={<Button variant="ghost" size="sm" disabled={pending}>Keluarkan</Button>} title={`Keluarkan ${name}?`} description="Orang ini langsung kehilangan akses ke semua lowongan dan kandidat di ruang kerja ini." action="Keluarkan" onConfirm={() => start(async () => { await removeMember(id); })} />
  );
}
