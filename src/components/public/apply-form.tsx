"use client";

import { FileText } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { Button } from "../ui/button";
import { Field, FormMessage, Input } from "../ui/field";

const MAX_BYTES = 5 * 1024 * 1024;
const fileProblem = (file: File | null) =>
  !file ? "Pilih file CV dulu." : file.type !== "application/pdf" ? "CV harus berupa PDF." : file.size > MAX_BYTES ? "Ukuran CV lebih dari 5 MB." : undefined;

export function ApplyForm({ jobId, isDemo, sample }: { jobId: string; isDemo: boolean; sample?: string | undefined }) {
  const [values, setValues] = useState({ name: "", email: "", portfolioUrl: "", consent: false });
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<"idle" | "saving" | "uploading" | "done">("idle");
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const picker = useRef<HTMLInputElement>(null);
  const busy = stage === "saving" || stage === "uploading";
  const bind = (key: "name" | "email" | "portfolioUrl") => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });

  async function fillSample() {
    const blob = await (await fetch(sample!)).blob();
    setFile(new File([blob], "contoh-cv.pdf", { type: "application/pdf" }));
    setValues({ name: "Pelamar Contoh", email: `pelamar-${Math.random().toString(36).slice(2, 7)}@example.com`, portfolioUrl: "", consent: true });
    setFields({});
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = fileProblem(file);
    setError("");
    setFields(problem ? { resume: problem } : {});
    if (problem) return;
    try {
      setStage("saving");
      const ticket = await api<{ applicationId: string; path: string }>("/api/applications", { jobId, ...values });
      setStage("uploading");
      const { error: uploadError } = await supabaseBrowser().storage.from("resumes").upload(ticket.path, file!, { contentType: "application/pdf" });
      if (uploadError) throw new ApiError("UPLOAD", "CV gagal diunggah. Periksa koneksimu lalu kirim lagi.");
      await api("/api/applications/submit", ticket);
      setStage("done");
    } catch (e) {
      setStage("idle");
      setError(e instanceof ApiError ? e.message : "Lamaran belum terkirim. Coba lagi.");
      if (e instanceof ApiError) setFields(e.fields);
    }
  }

  if (stage === "done") {
    return (
      <section className="rounded-2xl bg-pass-soft p-6" role="status">
        <h2 className="text-2xl font-semibold">Lamaranmu sudah diterima</h2>
        {isDemo ? <p className="mt-2 text-lg">CV-mu sedang dinilai. Ini lowongan demo, jadi tidak ada email yang dikirim. Masuk ke demo untuk melihat hasilnya dari sisi HR.</p> : <p className="mt-2 text-lg">Jika kamu lanjut ke tahap wawancara, undangannya dikirim ke {values.email}.</p>}
        {isDemo && <Button asChild className="mt-5"><a href="/login">Buka demo HR</a></Button>}
      </section>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5 rounded-2xl bg-mist p-6">
      <h2 className="text-2xl font-semibold">Lamar posisi ini</h2>
      {isDemo && <div className="space-y-3 rounded-lg bg-warn-soft p-4 text-warn"><p>Ini lowongan demo dan lamarannya terlihat oleh semua pengunjung. Jangan unggah CV atau data aslimu.</p>{sample && <Button type="button" variant="outline" size="sm" className="text-ink" onClick={fillSample}>Isi dengan CV contoh</Button>}</div>}
      <Field id="name" label="Nama lengkap" error={fields.name}>{(p) => <Input autoComplete="name" {...bind("name")} {...p} />}</Field>
      <Field id="email" label="Email" error={fields.email}>{(p) => <Input type="email" autoComplete="email" {...bind("email")} {...p} />}</Field>
      <Field id="portfolioUrl" label="LinkedIn, GitHub, atau portofolio (opsional)" error={fields.portfolioUrl}>{(p) => <Input type="url" placeholder="https://" {...bind("portfolioUrl")} {...p} />}</Field>
      <Field id="resume" label="CV" hint="PDF berisi teks, paling besar 5 MB." error={fields.resume}>
        {(p) => (
          <div className="flex items-center gap-3 rounded-lg border border-dashed border-[#8f8799] bg-paper p-3">
            <input ref={picker} type="file" accept="application/pdf" className="sr-only" onChange={(e) => { const chosen = e.target.files?.[0] ?? null; setFile(chosen); const problem = chosen ? fileProblem(chosen) : undefined; setFields((f) => ({ ...f, resume: problem ?? "" })); }} {...p} />
            <Button type="button" variant="outline" size="sm" onClick={() => picker.current?.click()}>{file ? "Ganti file" : "Pilih PDF"}</Button>
            {file ? <span className="flex min-w-0 items-center gap-2"><FileText className="size-4 shrink-0" aria-hidden /><span className="truncate">{file.name}</span></span> : <span className="text-muted">Belum ada file</span>}
          </div>
        )}
      </Field>
      <div>
        <label className="flex gap-3"><input type="checkbox" checked={values.consent} onChange={(e) => setValues((v) => ({ ...v, consent: e.target.checked }))} className="mt-1 size-5 shrink-0 accent-brand" /><span>Saya setuju CV saya disimpan untuk proses seleksi ini dan dibaca dengan bantuan AI. Keputusan akhir dibuat oleh tim HR.</span></label>
        {fields.consent && <p className="mt-1 text-sm font-medium text-brand">{fields.consent}</p>}
      </div>
      <FormMessage>{error}</FormMessage>
      <Button type="submit" className="w-full" disabled={busy}>{stage === "saving" ? "Menyimpan data" : stage === "uploading" ? "Mengunggah CV" : "Kirim lamaran"}</Button>
    </form>
  );
}
