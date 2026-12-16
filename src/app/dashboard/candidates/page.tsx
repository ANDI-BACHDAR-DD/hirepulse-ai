import type { Metadata } from "next";
import { z } from "zod";
import { CandidateTable } from "@/components/dashboard/candidate-table";
import { statusLabels } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { requireWorkspace } from "@/lib/auth";
import { listCandidates, listJobs } from "@/lib/queries";

export const metadata: Metadata = { title: "Kandidat" };

export default async function CandidatesPage({ searchParams }: PageProps<"/dashboard/candidates">) {
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? params[key].trim().slice(0, 100) : "") || undefined;
  const [q, status, job] = [text("q"), text("status"), z.uuid().safeParse(params.job).data];
  const { user, workspace } = await requireWorkspace();
  const [rows, jobRows] = await Promise.all([listCandidates(user.id, workspace.id, { q, status, job }), listJobs(user.id, workspace.id)]);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Kandidat</h1>
      {/* A plain GET form: filters live in the address, so a filtered list can be bookmarked or shared. */}
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.5fr_1.2fr_auto]">
        <label><span className="mb-1 block text-sm font-medium">Nama atau email</span><Input type="search" name="q" defaultValue={q} /></label>
        <label><span className="mb-1 block text-sm font-medium">Lowongan</span><Select name="job" defaultValue={job ?? ""}><option value="">Semua lowongan</option>{jobRows.map((r) => <option key={r.job.id} value={r.job.id}>{r.job.title}</option>)}</Select></label>
        <label><span className="mb-1 block text-sm font-medium">Status</span><Select name="status" defaultValue={status ?? ""}><option value="">Semua status</option><option value="SHORTLISTED">Kandidat pilihan</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></label>
        <Button variant="outline" className="self-end">Terapkan</Button>
      </form>
      <p className="text-muted" role="status">{rows.length} kandidat{rows.length === 200 && " terbaru ditampilkan. Pakai saringan untuk mempersempit"}</p>
      <CandidateTable rows={rows} />
    </div>
  );
}
