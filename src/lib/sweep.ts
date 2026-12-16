import { and, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { confirmUpload } from "./applications";
import { asServer } from "./db/client";
import { applications, interviews, organizations } from "./db/schema";
import { AppError } from "./errors";
import type { Job } from "./queue";

/** Daily safety net. Finds work that a crashed function, a closed tab or a lost request left behind. */
export async function findUnfinishedWork(now = new Date()): Promise<Job[]> {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  const work: Job[] = [];

  // The resume arrived but the browser closed before saying so.
  const drafts = await asServer((tx) => tx.select({ id: applications.id, path: applications.cvStoragePath }).from(applications)
    .where(and(eq(applications.status, "DRAFT"), lt(applications.createdAt, ago(60)))).limit(100));
  for (const draft of drafts) {
    const recovered = await confirmUpload(draft.id, draft.path ?? "").catch((e: unknown) => {
      if (e instanceof AppError) return false;
      throw e;
    });
    if (!recovered) await asServer((tx) => tx.delete(applications).where(and(eq(applications.id, draft.id), eq(applications.status, "DRAFT"))));
  }

  await asServer(async (tx) => {
    const stuck = await tx.select({ id: applications.id }).from(applications).where(eq(applications.status, "SCREENING")).limit(50);
    work.push(...stuck.map((r) => ({ type: "cv.screen" as const, id: r.id })));

    // Started but never finished: close it with the answers that exist.
    const abandoned = await tx.select({ id: interviews.id, applicationId: interviews.applicationId }).from(interviews)
      .innerJoin(organizations, and(eq(organizations.id, interviews.organizationId), eq(organizations.isDemo, false)))
      .where(and(isNotNull(interviews.startedAt), isNull(interviews.completedAt), lt(interviews.expiresAt, ago(30)))).limit(50);
    for (const row of abandoned) {
      await tx.update(interviews).set({ completedAt: now }).where(eq(interviews.id, row.id));
      await tx.update(applications).set({ status: "COMPLETED" }).where(eq(applications.id, row.applicationId));
    }

    const unscored = await tx.select({ id: interviews.id }).from(interviews).where(and(isNotNull(interviews.completedAt), isNull(interviews.finalScore))).limit(50);
    work.push(...unscored.map((r) => ({ type: "interview.evaluate" as const, id: r.id })));
    await tx.execute(sql`delete from private.rate_limits where window_start < now() - interval '1 day'`);
  });
  return work;
}
