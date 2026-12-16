import { and, eq, isNotNull, sql } from "drizzle-orm";
import { asServer } from "@/lib/db/client";
import { applications, interviewMessages, interviews, jobs, organizations, type IntegrityEvent } from "@/lib/db/schema";
import { hashToken, newToken } from "@/lib/tokens";
import { demoCandidates, demoCvText, demoJobs, demoQuestions } from "./data";

export const DEMO_SLUG = "acme-tech-indonesia";
export const DEMO_EMAIL = "demo@hirepulse.ai";
const ENGINE = "demo";
const DAY = 86_400_000;

/**
 * Rebuilds the demo workspace. With `olderThanHours` it only runs when the last reset is older than that,
 * so visitors arriving together share one reset. Returns the paths of uploaded resumes that can now be deleted.
 */
export async function resetDemo(options: { olderThanHours?: number } = {}): Promise<string[]> {
  return asServer(async (tx) => {
    const [org] = await tx.select().from(organizations).where(and(eq(organizations.slug, DEMO_SLUG), eq(organizations.isDemo, true))).for("update");
    if (!org) return [];
    const now = Date.now();
    if (options.olderThanHours && org.demoResetAt && now - org.demoResetAt.getTime() < options.olderThanHours * 3600_000) return [];

    const uploaded = await tx.select({ path: applications.cvStoragePath }).from(applications)
      .where(and(eq(applications.organizationId, org.id), isNotNull(applications.cvStoragePath)));
    await tx.delete(jobs).where(eq(jobs.organizationId, org.id));

    const savedJobs = await tx.insert(jobs).values(demoJobs.map((j, i) => ({
      organizationId: org.id, title: j.title, slug: j.slug, description: j.description, location: j.location,
      requiredSkills: j.skills, passingScore: j.passingScore, createdAt: new Date(now - (16 + i) * DAY),
    }))).returning();

    const jobId = (key: string) => savedJobs.find((j) => j.slug === demoJobs.find((d) => d.key === key)!.slug)!.id;
    const required = (key: string) => demoJobs.find((d) => d.key === key)!.skills;
    const appliedAt = (daysAgo: number, i: number) => new Date(now - daysAgo * DAY - (i + 1) * 37 * 60_000);

    const savedApplications = await tx.insert(applications).values(demoCandidates.map((c, i) => ({
      organizationId: org.id, jobId: jobId(c.job), candidateName: c.name,
      candidateEmail: `${c.name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
      cvExtractedText: demoCvText(c), cvScore: c.score, status: c.status, shortlisted: c.shortlisted ?? false,
      aiCvAnalysis: {
        score: c.score, matched_skills: c.matched, missing_skills: required(c.job).filter((s) => !c.matched.includes(s)),
        experience_years: c.years, summary: c.summary, red_flags: c.flags ?? [], engine: ENGINE,
      },
      createdAt: appliedAt(c.daysAgo, i),
    }))).returning({ id: applications.id, name: applications.candidateName });

    for (const [i, c] of demoCandidates.entries()) {
      if (!c.interview && c.status !== "INTERVIEW_INVITED") continue;
      const applicationId = savedApplications.find((a) => a.name === c.name)!.id;
      const invitedAt = appliedAt(c.daysAgo, i).getTime() + 2 * 60_000;
      const done = c.status === "COMPLETED";
      const startedAt = c.interview ? new Date(done ? invitedAt + 5 * 3600_000 : now - 7 * 60_000) : null;
      const answered = c.interview?.answers.length ?? 0;
      const logs: IntegrityEvent[] = [];
      for (let n = 0; startedAt && n < (c.interview?.switches ?? 0); n++) {
        logs.push({ type: "tab_hidden", at: new Date(startedAt.getTime() + (n + 1) * 47_000).toISOString(), question: Math.min(answered, 1 + Math.floor(n / 2)) });
      }
      if (startedAt && c.interview?.paste) logs.push({ type: "large_paste", at: new Date(startedAt.getTime() + 200_000).toISOString(), ...c.interview.paste });

      const [interview] = await tx.insert(interviews).values({
        organizationId: org.id, applicationId, accessToken: hashToken(newToken()),
        expiresAt: new Date(done ? invitedAt + 2 * DAY : now + 2 * DAY), startedAt,
        completedAt: done && startedAt ? new Date(startedAt.getTime() + 14 * 60_000) : null,
        currentQuestion: c.interview ? Math.min(5, done ? 5 : answered + 1) : 0,
        finalScore: c.interview?.result?.final_score ?? null,
        aiFinalVerdict: c.interview?.result ? { ...c.interview.result, engine: ENGINE } : null,
        tabSwitchCount: c.interview?.switches ?? 0, integrityLogs: logs, createdAt: new Date(invitedAt),
      }).returning({ id: interviews.id });

      if (c.interview) {
        await tx.insert(interviewMessages).values(c.interview.answers.flatMap(([answer, seconds], q) => [
          { organizationId: org.id, interviewId: interview!.id, questionNumber: q + 1, sender: "AI" as const, content: demoQuestions[c.job][q]! },
          { organizationId: org.id, interviewId: interview!.id, questionNumber: q + 1, sender: "CANDIDATE" as const, content: answer, timeTakenSeconds: seconds },
        ]));
      }
    }
    await tx.update(organizations).set({ demoResetAt: sql`now()` }).where(eq(organizations.id, org.id));
    return uploaded.flatMap((u) => (u.path ? [u.path] : []));
  });
}
