import type { Metadata } from "next";
import Link from "next/link";
import { JobStatusToggle } from "@/components/dashboard/job-form";
import { Button } from "@/components/ui/button";
import { requireWorkspace } from "@/lib/auth";
import { listJobs } from "@/lib/queries";

export const metadata: Metadata = { title: "Lowongan" };

export default async function JobsPage() {
  const { user, workspace } = await requireWorkspace();
  const rows = await listJobs(user.id, workspace.id);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-semibold">Lowongan</h1><Button asChild><Link href="/dashboard/jobs/new">Buat lowongan</Link></Button></div>
      {!rows.length && <p className="rounded-xl bg-mist p-6 text-muted">Belum ada lowongan. Buat satu untuk mulai menerima lamaran.</p>}
      <ul className="border-t">
        {rows.map(({ job, applicants }) => (
          <li key={job.id} className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b py-5">
            <div className="min-w-64 flex-1">
              <h2 className="text-xl font-semibold">{job.title}</h2>
              <p className="text-muted">{[job.location, `batas skor ${job.passingScore}`, job.status === "OPEN" ? "menerima lamaran" : "ditutup"].filter(Boolean).join(", ")}</p>
            </div>
            <Link href={`/dashboard/candidates?job=${job.id}`} className="font-medium underline underline-offset-4">{applicants} pelamar</Link>
            <div className="flex flex-wrap gap-2">
              {job.status === "OPEN" && <Button asChild variant="outline" size="sm"><Link href={`/jobs/${workspace.slug}/${job.slug}`}>Lihat halaman</Link></Button>}
              <Button asChild variant="outline" size="sm"><Link href={`/dashboard/jobs/${job.id}`}>Ubah</Link></Button>
              <JobStatusToggle id={job.id} status={job.status} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
