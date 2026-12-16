import Link from "next/link";
import { CandidateTable } from "@/components/dashboard/candidate-table";
import { ScoreStrip } from "@/components/score-strip";
import { Button } from "@/components/ui/button";
import { requireWorkspace } from "@/lib/auth";
import { demoJobs } from "@/lib/demo/data";
import { getMetrics, listCandidates, listJobs } from "@/lib/queries";

export default async function OverviewPage() {
  const { user, workspace } = await requireWorkspace();
  const [metrics, jobRows, candidates] = await Promise.all([getMetrics(user.id, workspace.id), listJobs(user.id, workspace.id), listCandidates(user.id, workspace.id)]);
  const open = jobRows.filter((r) => r.job.status === "OPEN");

  if (!jobRows.length) {
    return (
      <section className="max-w-xl space-y-4 py-10">
        <h1 className="text-3xl font-semibold">Buat lowongan pertamamu</h1>
        <p className="text-lg text-muted">Tulis keahlian yang dicari dan batas skornya. Setelah itu bagikan tautannya, dan setiap CV yang masuk langsung dinilai.</p>
        <Button asChild><Link href="/dashboard/jobs/new">Buat lowongan</Link></Button>
      </section>
    );
  }

  const figures = [
    ["Pelamar", metrics.applicants, "semua lowongan"],
    ["Rata-rata skor CV", metrics.averageScore ?? "–", "dari 100"],
    ["Wawancara selesai", metrics.invited ? `${Math.round((metrics.finished / metrics.invited) * 100)}%` : "–", `${metrics.finished} dari ${metrics.invited} undangan`],
    ["Kandidat pilihan", metrics.shortlisted, "ditandai tim"],
  ] as const;

  return (
    <div className="space-y-12">
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-3xl font-semibold">Ringkasan</h1>
          {metrics.toReview > 0 && <Button asChild variant="outline"><Link href="/dashboard/candidates?status=NEEDS_REVIEW">Tinjau {metrics.toReview} kandidat</Link></Button>}
        </div>
        <dl className="grid grid-cols-2 gap-y-6 border-y py-5 lg:grid-cols-4">
          {figures.map(([label, value, note]) => (
            <div key={label} className="flex flex-col pr-4">
              <dt className="text-muted">{label}</dt>
              <dd className="text-3xl font-semibold">{value}</dd>
              <dd className="text-sm text-muted">{note}</dd>
            </div>
          ))}
        </dl>
      </section>

      {workspace.isDemo && (
        <section className="grid gap-x-12 gap-y-5 rounded-2xl bg-mist p-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <h2 className="text-2xl font-semibold">Lihat AI bekerja</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-lg">
              <li>Kirim CV contoh ke lowongan Backend Engineer.</li>
              <li>Buka Kandidat, lalu pilih Pelamar Contoh untuk membaca penilaian AI.</li>
              <li>Buat tautan wawancara di halaman itu dan jawab pertanyaan dari AI.</li>
            </ol>
          </div>
          <Button asChild size="lg"><Link href={`/jobs/${workspace.slug}/${demoJobs[0]!.slug}`}>Kirim CV contoh</Link></Button>
        </section>
      )}

      <section className="space-y-5">
        <div>
          <h2 className="text-2xl font-semibold">Sebaran skor CV</h2>
          <p className="text-muted">Satu bulatan satu kandidat. Garis tegak adalah batas undangan wawancara.</p>
        </div>
        <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
          {open.map(({ job }) => {
            const scored = candidates.filter((c) => c.jobId === job.id && c.cvScore !== null);
            return (
              <div key={job.id}>
                <div className="mb-3 flex justify-between gap-4">
                  <Link href={`/dashboard/candidates?job=${job.id}`} className="font-semibold hover:underline">{job.title}</Link>
                  <span className="shrink-0 text-muted">batas {job.passingScore}</span>
                </div>
                {scored.length ? <ScoreStrip threshold={job.passingScore} points={scored.map((c) => ({ id: c.id, name: c.name, score: c.cvScore!, href: `/dashboard/candidates/${c.id}` }))} /> : <p className="text-muted">Belum ada CV yang dinilai.</p>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl font-semibold">Lamaran terbaru</h2>
          <Link href="/dashboard/candidates" className="font-medium text-brand underline underline-offset-4">Semua kandidat</Link>
        </div>
        <CandidateTable rows={candidates.slice(0, 6)} />
      </section>
    </div>
  );
}
