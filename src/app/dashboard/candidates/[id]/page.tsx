import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CandidateActions, LiveStatus } from "@/components/dashboard/candidate-actions";
import { engineLabel, StatusBadge, verdictLabels } from "@/components/status";
import { requireWorkspace } from "@/lib/auth";
import { MAX_ATTEMPTS } from "@/lib/limits";
import { getCandidate } from "@/lib/queries";
import { formatDateTime, formatDuration } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail kandidat" };

const Skills = ({ title, items, found }: { title: string; items: string[]; found: boolean }) => (
  <div>
    <h3 className="text-sm font-medium text-muted">{title}</h3>
    {items.length ? <ul className="mt-1.5 flex flex-wrap gap-2">{items.map((s) => <li key={s} className={found ? "rounded-md bg-pass-soft px-2.5 py-1 font-medium text-pass" : "rounded-md border border-dashed border-muted px-2.5 py-1 text-muted"}>{s}</li>)}</ul> : <p className="mt-1">Tidak ada</p>}
  </div>
);

const Points = ({ title, items }: { title: string; items: string[] }) => items.length > 0 && (
  <div><h3 className="font-semibold">{title}</h3><ul className="mt-1 list-disc space-y-1 pl-5">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>
);

export default async function CandidatePage({ params }: PageProps<"/dashboard/candidates/[id]">) {
  const id = z.uuid().safeParse((await params).id);
  const { user, workspace } = await requireWorkspace();
  const data = id.success && (await getCandidate(user.id, workspace.id, id.data));
  if (!data) notFound();
  const { application: a, job, interview, transcript } = data;
  const cv = a.aiCvAnalysis;
  const verdict = interview?.aiFinalVerdict;
  const pastes = interview?.integrityLogs.filter((e) => e.type === "large_paste") ?? [];
  const unscored = Boolean(interview?.completedAt && interview.finalScore === null);
  // The background job has used its attempts, so waiting longer will not help.
  const stalled = unscored && interview!.attempts >= MAX_ATTEMPTS;
  const waiting = a.status === "SCREENING" || (unscored && !stalled);

  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <Link href="/dashboard/candidates" className="font-medium text-brand underline underline-offset-4">Semua kandidat</Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div>
            <h1 className="text-3xl font-semibold">{a.candidateName}</h1>
            <p className="mt-1 text-muted">{job.title}, melamar {formatDateTime(a.createdAt)}</p>
            <p className="mt-1 flex flex-wrap gap-x-4"><a href={`mailto:${a.candidateEmail}`} className="underline underline-offset-4">{a.candidateEmail}</a>{a.portfolioUrl && <a href={a.portfolioUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-4">Portofolio</a>}</p>
          </div>
          <StatusBadge status={a.status} />
        </div>
        <CandidateActions
          id={a.id} status={a.status} shortlisted={a.shortlisted} started={Boolean(interview?.startedAt)}
          canRetry={waiting || stalled || (a.status === "NEEDS_REVIEW" && Boolean(a.processingError && a.cvStoragePath))}
        />
        {waiting && <LiveStatus id={a.id} status={a.status} finalScore={interview?.finalScore ?? null} />}
        {stalled && <p className="rounded-lg bg-warn-soft px-4 py-3 text-warn">Layanan AI belum bisa menilai wawancara ini. Semua jawaban tersimpan di bawah. Tekan Nilai ulang untuk mencoba lagi.</p>}
        {a.processingError && <p className="rounded-lg bg-warn-soft px-4 py-3 text-warn">{a.processingError}</p>}
        {a.inviteEmail === "FAILED" && <p className="rounded-lg bg-warn-soft px-4 py-3 text-warn">Email undangan gagal terkirim. Buat tautan wawancara lalu kirim sendiri ke kandidat.</p>}
      </header>

      <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-12">
          <section className="space-y-5">
            <div className="flex items-baseline justify-between gap-4 border-b pb-3">
              <h2 className="text-2xl font-semibold">Penilaian CV</h2>
              {cv && <p className="whitespace-nowrap"><strong className={`text-3xl ${a.cvScore! >= job.passingScore ? "text-pass" : ""}`}>{a.cvScore}</strong><span className="text-muted"> / batas {job.passingScore}</span></p>}
            </div>
            {cv ? (
              <>
                <p className="text-lg leading-relaxed">{cv.summary}</p>
                <div className="grid gap-5 sm:grid-cols-2"><Skills title="Keahlian yang cocok" items={cv.matched_skills} found /><Skills title="Belum terlihat di CV" items={cv.missing_skills} found={false} /></div>
                <p>Perkiraan pengalaman relevan: <strong>{cv.experience_years} tahun</strong></p>
                {cv.red_flags.length > 0 && <div className="rounded-lg bg-warn-soft p-4 text-warn"><h3 className="font-semibold">Perlu ditanyakan</h3><ul className="mt-1 list-disc space-y-1 pl-5">{cv.red_flags.map((f) => <li key={f}>{f}</li>)}</ul></div>}
                <p className="text-sm text-muted">{engineLabel(cv.engine)}. Skor adalah bahan pertimbangan, bukan keputusan.</p>
              </>
            ) : <p className="text-muted">{a.status === "SCREENING" ? "CV sedang dibaca. Biasanya selesai dalam satu menit." : "CV ini belum punya skor."}</p>}
          </section>

          {interview && (
            <section className="space-y-5">
              <div className="flex items-baseline justify-between gap-4 border-b pb-3">
                <h2 className="text-2xl font-semibold">Wawancara</h2>
                {verdict && <p className="whitespace-nowrap"><strong className="text-3xl">{interview.finalScore}</strong><span className="text-muted"> {verdictLabels[verdict.verdict].toLowerCase()}</span></p>}
              </div>
              {verdict ? (
                <>
                  <p className="text-lg leading-relaxed whitespace-pre-line">{verdict.detailed_feedback}</p>
                  <div className="grid gap-5 sm:grid-cols-2"><Points title="Kekuatan" items={verdict.technical_strengths} /><Points title="Perlu diperkuat" items={verdict.areas_for_improvement} /></div>
                  <p className="text-sm text-muted">{engineLabel(verdict.engine)}.</p>
                </>
              ) : <p className="text-muted">{interview.completedAt ? "Jawaban sudah masuk, tetapi belum punya skor." : interview.startedAt ? `Kandidat sedang di pertanyaan ${interview.currentQuestion} dari 5.` : interview.expiresAt < new Date() ? "Tautan wawancara kedaluwarsa sebelum dibuka." : `Menunggu kandidat. Tautan berlaku sampai ${formatDateTime(interview.expiresAt)}.`}</p>}
              {transcript.length > 0 && (
                <ol className="space-y-6">
                  {transcript.map((t) => (
                    <li key={t.number} className="grid grid-cols-[2rem_minmax(0,1fr)]">
                      <span className="text-xl font-semibold text-brand">{t.number}</span>
                      <div className="space-y-2">
                        <p className="font-semibold">{t.question}</p>
                        <p className="leading-relaxed whitespace-pre-wrap">{t.answer ?? <span className="text-muted">Tidak dijawab</span>}</p>
                        {t.seconds !== null && <p className="text-sm text-muted">Dijawab dalam {formatDuration(t.seconds)}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-10 lg:sticky lg:top-6">
          {interview?.startedAt && (
            <section>
              <h2 className="text-xl font-semibold">Laporan integritas</h2>
              <dl className="mt-3 grid grid-cols-2 gap-4"><div><dt className="text-muted">Pindah tab</dt><dd className="text-2xl font-semibold">{interview.tabSwitchCount} kali</dd></div><div><dt className="text-muted">Tempel teks panjang</dt><dd className="text-2xl font-semibold">{pastes.length} kali</dd></div></dl>
              {interview.integrityLogs.length > 0 && (
                <details className="mt-3"><summary className="font-medium">Lihat catatan waktu</summary>
                  <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-sm">{interview.integrityLogs.map((e, i) => <li key={i}>{formatDateTime(e.at)}, pertanyaan {e.question}: {e.type === "tab_hidden" ? "meninggalkan halaman" : `menempel ${e.characters} karakter`}</li>)}</ul>
                </details>
              )}
              <p className="mt-3 text-sm text-muted">Angka ini hanya petunjuk. Kandidat bisa berpindah tab karena notifikasi atau alat bantu.</p>
            </section>
          )}
          <section>
            <div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl font-semibold">CV asli</h2><a href={`/api/resumes/${a.id}`} target="_blank" className="font-medium text-brand underline underline-offset-4">Buka di tab baru</a></div>
            <iframe src={`/api/resumes/${a.id}`} title={`CV ${a.candidateName}`} loading="lazy" className="h-[34rem] w-full rounded-lg border bg-mist" />
          </section>
        </aside>
      </div>
    </div>
  );
}
