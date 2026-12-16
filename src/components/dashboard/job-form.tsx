"use client";

import { useActionState, useState, useTransition } from "react";
import type { FormState } from "@/app/auth/actions";
import { saveJob, setJobStatus } from "@/app/dashboard/actions";
import type { JobRow } from "@/lib/db/schema";
import { Button } from "../ui/button";
import { Field, FormMessage, Input, Textarea } from "../ui/field";
import { SubmitButton } from "../ui/submit-button";

export function JobForm({ job }: { job?: JobRow }) {
  const [state, action] = useActionState<FormState, FormData>(saveJob.bind(null, job?.id ?? null), {});
  // Controlled, because React clears uncontrolled fields after a form action, even when validation fails.
  const [values, setValues] = useState({ title: job?.title ?? "", location: job?.location ?? "", skills: job?.requiredSkills.join(", ") ?? "", description: job?.description ?? "", passingScore: String(job?.passingScore ?? 75) });
  const bind = (key: keyof typeof values) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });
  return (
    <form action={action} className="space-y-6" noValidate>
      <Field id="title" label="Nama posisi" error={state.fields?.title}>{(p) => <Input {...bind("title")} {...p} />}</Field>
      <Field id="location" label="Lokasi" hint="Contoh: Yogyakarta, hybrid" error={state.fields?.location}>{(p) => <Input {...bind("location")} {...p} />}</Field>
      <Field id="skills" label="Keahlian wajib" hint="Pisahkan dengan koma. CV dinilai terutama dari daftar ini." error={state.fields?.skills}>{(p) => <Input {...bind("skills")} {...p} />}</Field>
      <Field id="description" label="Deskripsi pekerjaan" hint="Awali baris dengan tanda hubung untuk membuat daftar." error={state.fields?.description}>{(p) => <Textarea rows={12} {...bind("description")} {...p} />}</Field>
      <Field id="passingScore" label={`Batas skor undangan: ${values.passingScore}`} hint="Kandidat dengan skor ini atau lebih langsung diundang. Yang di bawahnya menunggu tinjauanmu." error={state.fields?.passingScore}>{(p) => <input type="range" min={0} max={100} className="block w-full accent-brand" {...bind("passingScore")} {...p} />}</Field>
      <FormMessage>{state.error}</FormMessage>
      <SubmitButton pendingText="Menyimpan">{job ? "Simpan perubahan" : "Terbitkan lowongan"}</SubmitButton>
    </form>
  );
}

export function JobStatusToggle({ id, status }: { id: string; status: "OPEN" | "CLOSED" }) {
  const [pending, start] = useTransition();
  return <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(async () => { await setJobStatus(id, status === "OPEN" ? "CLOSED" : "OPEN"); })}>{status === "OPEN" ? "Tutup" : "Buka lagi"}</Button>;
}
