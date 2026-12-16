import { and, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { analyzeCv, evaluateInterview } from "./ai/tasks";
import { asServer } from "./db/client";
import { applications, interviews, jobs, organizations } from "./db/schema";
import { sendInvite } from "./email";
import { appUrl } from "./env";
import { loadExchanges } from "./interview/exchanges";
import { issueInvite } from "./invites";
import { MAX_ATTEMPTS } from "./limits";
import { log } from "./log";
import { readPdfText, UnreadablePdfError } from "./pdf";
import { supabaseAnonymous } from "./supabase/anonymous";

const LOCK_MS = 3 * 60_000;

async function downloadResume(path: string): Promise<Uint8Array> {
  const { data, error } = await supabaseAnonymous().storage.from("resumes").download(path);
  if (error) throw new Error(`Resume download failed: ${error.message}`);
  return new Uint8Array(await data.arrayBuffer());
}

/** Everything that leaves the process, so tests can replace it. */
export const services = { downloadResume, analyzeCv, evaluateInterview, sendInvite };
export type Services = typeof services;
export type Outcome = "done" | "skipped";

/**
 * Scores one resume. Safe to run twice: a job is claimed with a short lock, and the result is
 * only written while the application is still in SCREENING. Temporary failures throw, so the queue retries.
 */
export async function screenApplication(id: string, use: Services = services): Promise<Outcome> {
  const now = new Date();
  const claimed = await asServer(async (tx) => {
    const [row] = await tx
      .update(applications)
      .set({ attempts: sql`${applications.attempts} + 1`, lockedUntil: new Date(now.getTime() + LOCK_MS) })
      .where(and(eq(applications.id, id), eq(applications.status, "SCREENING"), or(isNull(applications.lockedUntil), lt(applications.lockedUntil, now))))
      .returning();
    if (!row) return null;
    const [context] = await tx
      .select({ job: jobs, organization: organizations })
      .from(jobs).innerJoin(organizations, eq(organizations.id, jobs.organizationId))
      .where(eq(jobs.id, row.jobId));
    return context ? { row, ...context } : null;
  });
  if (!claimed) return "skipped";
  const { row, job, organization } = claimed;

  const finish = (values: Partial<typeof applications.$inferInsert>) =>
    asServer((tx) => tx.update(applications).set({ ...values, lockedUntil: null }).where(and(eq(applications.id, id), eq(applications.status, "SCREENING"))));

  try {
    if (!row.cvStoragePath) throw new UnreadablePdfError("File CV tidak ditemukan.");
    const text = await readPdfText(await use.downloadResume(row.cvStoragePath));
    const analysis = await use.analyzeCv(text, job);
    const passed = analysis.score >= job.passingScore;

    const invite = await asServer(async (tx) => {
      const [saved] = await tx
        .update(applications)
        // Below the threshold a person decides. The system never rejects a candidate by itself.
        .set({ cvExtractedText: text, cvScore: analysis.score, aiCvAnalysis: analysis, status: "NEEDS_REVIEW", lockedUntil: null, processingError: null })
        .where(and(eq(applications.id, id), eq(applications.status, "SCREENING")))
        .returning({ id: applications.id });
      return saved && passed ? issueInvite(tx, row, now) : null;
    });
    log("info", "cv.screened", { applicationId: id, score: analysis.score, engine: analysis.engine, passed });

    // Anyone can type any address into a public demo form, so the demo never sends email.
    if (invite && !organization.isDemo) {
      const status = await use
        .sendInvite({
          to: row.candidateEmail, candidateName: row.candidateName, jobTitle: job.title, organizationName: organization.name,
          link: appUrl(`/interview/${invite.token}`), expiresAt: invite.expiresAt,
        })
        .then((sent) => (sent ? ("SENT" as const) : ("NOT_SENT" as const)))
        .catch((error: unknown) => {
          log("error", "email.failed", { applicationId: id, error });
          return "FAILED" as const;
        });
      await asServer((tx) => tx.update(applications).set({ inviteEmail: status }).where(eq(applications.id, id)));
    }
    return "done";
  } catch (error) {
    if (error instanceof UnreadablePdfError) {
      await finish({ status: "NEEDS_REVIEW", processingError: error.message });
      return "done";
    }
    if (row.attempts >= MAX_ATTEMPTS) {
      log("error", "cv.gave_up", { applicationId: id, error });
      await finish({ status: "NEEDS_REVIEW", processingError: "CV gagal diproses setelah 3 kali percobaan. Buka PDF-nya dan nilai secara manual." });
      return "done";
    }
    await finish({});
    throw error;
  }
}

/** Scores a finished interview. Same claim-and-check approach as above. */
export async function evaluateCompletedInterview(id: string, use: Services = services): Promise<Outcome> {
  const now = new Date();
  const claimed = await asServer(async (tx) => {
    const [row] = await tx
      .update(interviews)
      .set({ attempts: sql`${interviews.attempts} + 1`, lockedUntil: new Date(now.getTime() + LOCK_MS) })
      .where(and(eq(interviews.id, id), isNotNull(interviews.completedAt), isNull(interviews.finalScore), or(isNull(interviews.lockedUntil), lt(interviews.lockedUntil, now))))
      .returning();
    if (!row) return null;
    const [job] = await tx.select({ title: jobs.title, description: jobs.description, requiredSkills: jobs.requiredSkills })
      .from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).where(eq(applications.id, row.applicationId));
    return job ? { row, job, exchanges: await loadExchanges(tx, id) } : null;
  });
  if (!claimed) return "skipped";

  try {
    const verdict = await use.evaluateInterview(claimed.job, claimed.exchanges);
    await asServer((tx) => tx.update(interviews).set({ finalScore: verdict.final_score, aiFinalVerdict: verdict, lockedUntil: null }).where(eq(interviews.id, id)));
    log("info", "interview.scored", { interviewId: id, score: verdict.final_score, engine: verdict.engine });
    return "done";
  } catch (error) {
    await asServer((tx) => tx.update(interviews).set({ lockedUntil: null }).where(eq(interviews.id, id)));
    throw error;
  }
}
