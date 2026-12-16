import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { applicationInput, confirmUpload, createDraft } from "@/lib/applications";
import { asServer } from "@/lib/db/client";
import { applications, interviews, organizations } from "@/lib/db/schema";
import { demoCvText, demoCandidates } from "@/lib/demo/data";
import { textToPdf } from "@/lib/demo/pdf";
import { DEMO_SLUG, resetDemo } from "@/lib/demo/reset";
import { getInterview, saveProgress, startInterview, submitAnswer, type InterviewDeps } from "@/lib/interview/service";
import { loadExchanges } from "@/lib/interview/exchanges";
import { issueInvite } from "@/lib/invites";
import { readPdfText } from "@/lib/pdf";
import { evaluateCompletedInterview, screenApplication, type Services } from "@/lib/pipeline";
import { findUnfinishedWork } from "@/lib/sweep";
import { admin, analysis, createApplication, createJob, readApplication, signUp } from "./support/fixtures";

let organizationId: string;
let pdf: Uint8Array;
beforeAll(async () => {
  organizationId = (await signUp("Perekrut")).organizationId;
  pdf = await textToPdf(demoCvText(demoCandidates[0]!));
});

const fakes = (over: Partial<Services> = {}): Services => ({
  downloadResume: async () => pdf.slice(),
  analyzeCv: async () => analysis(80),
  evaluateInterview: async () => ({ final_score: 90, verdict: "STRONG_HIRE", technical_strengths: [], areas_for_improvement: [], detailed_feedback: "Bagus", engine: "test" }),
  sendInvite: vi.fn(async () => true),
  ...over,
});

describe("applying", () => {
  const form = (jobId: string, email = "Siti@Example.com") => applicationInput.parse({ jobId, name: "Siti", email, portfolioUrl: "", consent: true });

  it("needs the file before HR sees anything, and confirms only once", async () => {
    const draft = await createDraft(form((await createJob(organizationId)).id));
    await expect(confirmUpload(draft.applicationId, draft.path)).rejects.toMatchObject({ code: "NO_FILE" });
    await admin`insert into storage.objects (bucket_id, name) values ('resumes', ${draft.path})`;
    await expect(confirmUpload(draft.applicationId, "path/lain.pdf")).rejects.toMatchObject({ status: 404 });
    expect(await confirmUpload(draft.applicationId, draft.path)).toBe(true);
    expect(await confirmUpload(draft.applicationId, draft.path)).toBe(false);
    expect((await readApplication(draft.applicationId)).candidateEmail).toBe("siti@example.com");
  });
  it("allows one application per email per job", async () => {
    const job = await createJob(organizationId);
    const [a, b] = [await createDraft(form(job.id)), await createDraft(form(job.id))];
    await admin`insert into storage.objects (bucket_id, name) values ('resumes', ${a.path}), ('resumes', ${b.path})`;
    await confirmUpload(a.applicationId, a.path);
    await expect(confirmUpload(b.applicationId, b.path)).rejects.toMatchObject({ code: "ALREADY_APPLIED" });
    await expect(createDraft(form(job.id))).rejects.toMatchObject({ code: "ALREADY_APPLIED" });
  });
  it("refuses a closed job and an unsafe link", async () => {
    const job = await createJob(organizationId, { status: "CLOSED" });
    await expect(createDraft(form(job.id))).rejects.toMatchObject({ code: "JOB_CLOSED" });
    expect(applicationInput.safeParse({ jobId: job.id, name: "Siti", email: "a@b.co", portfolioUrl: "javascript:alert(1)", consent: true }).success).toBe(false);
  });
});

describe("screening", () => {
  it("reads a real PDF", async () => {
    expect(await readPdfText(pdf.slice())).toContain("Raka Mahendra");
    await expect(readPdfText(new TextEncoder().encode("<html>bukan pdf</html>"))).rejects.toThrow("bukan PDF");
  });
  it("invites at exactly the passing score and emails a link that works", async () => {
    const application = await createApplication(await createJob(organizationId, { passingScore: 80 }));
    const use = fakes();
    expect(await screenApplication(application.id, use)).toBe("done");
    expect(await readApplication(application.id)).toMatchObject({ status: "INTERVIEW_INVITED", cvScore: 80, inviteEmail: "SENT" });
    const { link } = vi.mocked(use.sendInvite).mock.calls[0]![0];
    expect(await getInterview(link.split("/").pop()!)).toMatchObject({ phase: "ready", candidateName: "Budi" });
  });
  it("leaves the decision to HR below the passing score", async () => {
    const application = await createApplication(await createJob(organizationId, { passingScore: 81 }));
    const use = fakes();
    await screenApplication(application.id, use);
    expect((await readApplication(application.id)).status).toBe("NEEDS_REVIEW");
    expect(use.sendInvite).not.toHaveBeenCalled();
  });
  it("runs once when two workers pick up the same job", async () => {
    const application = await createApplication(await createJob(organizationId));
    const analyzeCv = vi.fn(async () => analysis(90));
    const results = await Promise.all([screenApplication(application.id, fakes({ analyzeCv })), screenApplication(application.id, fakes({ analyzeCv }))]);
    expect(results.sort()).toEqual(["done", "skipped"]);
    expect(analyzeCv).toHaveBeenCalledTimes(1);
  });
  it("retries a temporary failure three times, then hands over to HR", async () => {
    const application = await createApplication(await createJob(organizationId));
    const use = fakes({ downloadResume: async () => { throw new Error("storage down"); } });
    await expect(screenApplication(application.id, use)).rejects.toThrow();
    await expect(screenApplication(application.id, use)).rejects.toThrow();
    await screenApplication(application.id, use);
    expect(await readApplication(application.id)).toMatchObject({ status: "NEEDS_REVIEW", processingError: expect.stringContaining("3 kali") });
  });
  it("explains an unreadable file instead of retrying it", async () => {
    const application = await createApplication(await createJob(organizationId));
    await screenApplication(application.id, fakes({ downloadResume: async () => new TextEncoder().encode("bukan pdf") }));
    expect(await readApplication(application.id)).toMatchObject({ status: "NEEDS_REVIEW", processingError: "File ini bukan PDF." });
  });
});

describe("interview", () => {
  const deps: InterviewDeps = { ask: async (n) => `Pertanyaan ke-${n}, jelaskan?` };
  const later = (seconds: number) => new Date(Date.now() + seconds * 1000);
  async function invite() {
    const application = await createApplication(await createJob(organizationId), { cvExtractedText: "CV" });
    const { token } = await asServer((tx) => issueInvite(tx, application));
    return { token, application };
  }
  const row = async (applicationId: string) => (await asServer((tx) => tx.select().from(interviews).where(eq(interviews.applicationId, applicationId))))[0]!;

  it("goes from start to score, then closes the link", async () => {
    const { token, application } = await invite();
    expect(await startInterview(token, deps)).toMatchObject({ phase: "active", number: 1, secondsLeft: 180 });
    expect((await readApplication(application.id)).status).toBe("IN_PROGRESS");
    for (let n = 1; n < 5; n++) expect((await submitAnswer(token, { question: n, answer: `Jawaban ${n}` }, deps)).view).toMatchObject({ number: n + 1 });
    const { view, completedId } = await submitAnswer(token, { question: 5, answer: "Selesai" }, deps);
    expect(view).toEqual({ phase: "completed" });
    expect((await readApplication(application.id)).status).toBe("COMPLETED");
    await expect(startInterview(token, deps)).rejects.toMatchObject({ code: "COMPLETED" });
    await evaluateCompletedInterview(completedId!, fakes());
    expect(await row(application.id)).toMatchObject({ finalScore: 90 });
    expect(await evaluateCompletedInterview(completedId!, fakes())).toBe("skipped");
  });
  it("keeps the timer and the draft across a refresh", async () => {
    const { token } = await invite();
    await startInterview(token, deps);
    await admin`update interviews set question_started_at = now() - interval '60 seconds' where access_token is not null and started_at is not null and completed_at is null`;
    await saveProgress(token, { question: 1, draft: "Setengah jadi", events: [] });
    const view = await getInterview(token, deps);
    expect(view).toMatchObject({ number: 1, draft: "Setengah jadi" });
    expect(view.phase === "active" && view.secondsLeft).toBeGreaterThan(115);
    expect(view.phase === "active" && view.secondsLeft).toBeLessThanOrEqual(120);
  });
  it("uses the saved draft when an answer arrives after time is up", async () => {
    const { token, application } = await invite();
    await startInterview(token, deps);
    await saveProgress(token, { question: 1, draft: "Draf tepat waktu", events: [] });
    await submitAnswer(token, { question: 1, answer: "Ditulis setelah waktu habis" }, deps, later(300));
    const [first] = await asServer(async (tx) => loadExchanges(tx, (await row(application.id)).id));
    expect(first).toMatchObject({ answer: "Draf tepat waktu", seconds: 180 });
  });
  it("moves on when the tab was closed until time ran out", async () => {
    const { token } = await invite();
    await startInterview(token, deps);
    expect(await getInterview(token, deps, later(600))).toMatchObject({ phase: "active", number: 2, secondsLeft: 180 });
  });
  it("stores one answer when the button is pressed twice", async () => {
    const { token, application } = await invite();
    await startInterview(token, deps);
    const views = await Promise.all([1, 2].map(() => submitAnswer(token, { question: 1, answer: "Sama" }, deps)));
    expect(views.map((v) => v.view)).toEqual([expect.objectContaining({ number: 2 }), expect.objectContaining({ number: 2 })]);
    expect((await row(application.id)).currentQuestion).toBe(2);
  });
  it("cannot skip ahead", async () => {
    const { token } = await invite();
    await startInterview(token, deps);
    await expect(submitAnswer(token, { question: 4, answer: "Lompat" }, deps)).rejects.toMatchObject({ code: "OUT_OF_SYNC" });
  });
  it("rejects wrong, expired and replaced links", async () => {
    const { token, application } = await invite();
    await expect(getInterview("x".repeat(43), deps)).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    await expect(getInterview(token, deps, later(49 * 3600))).rejects.toMatchObject({ code: "EXPIRED" });
    const { token: replacement } = await asServer((tx) => issueInvite(tx, application));
    await expect(getInterview(token, deps)).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    await startInterview(replacement, deps);
    await expect(asServer((tx) => issueInvite(tx, application))).rejects.toMatchObject({ code: "ALREADY_STARTED" });
  });
  it("counts tab switches and logs a paste without its content", async () => {
    const { token, application } = await invite();
    await startInterview(token, deps);
    await saveProgress(token, { question: 1, events: [{ type: "tab_hidden" }, { type: "large_paste", characters: 500 }, { type: "tab_hidden" }] });
    const saved = await row(application.id);
    expect(saved.tabSwitchCount).toBe(2);
    expect(saved.integrityLogs[1]).toMatchObject({ type: "large_paste", characters: 500, question: 1 });
  });
});

describe("daily sweep", () => {
  it("recovers an uploaded draft, removes an empty one and closes an abandoned interview", async () => {
    const job = await createJob(organizationId);
    const old = new Date(Date.now() - 2 * 3600_000);
    const [arrived, empty] = [await createApplication(job, { status: "DRAFT", createdAt: old }), await createApplication(job, { status: "DRAFT", createdAt: old })];
    await admin`insert into storage.objects (bucket_id, name) values ('resumes', ${arrived.cvStoragePath})`;
    const left = await createApplication(job, { status: "IN_PROGRESS" });
    await asServer((tx) => tx.insert(interviews).values({ organizationId, applicationId: left.id, accessToken: "lama", expiresAt: new Date(Date.now() - 86_400_000), startedAt: new Date(Date.now() - 90_000_000), currentQuestion: 2 }));
    const work = await findUnfinishedWork();
    expect(work).toContainEqual({ type: "cv.screen", id: arrived.id });
    expect(await readApplication(empty.id)).toBeUndefined();
    expect((await readApplication(left.id)).status).toBe("COMPLETED");
  });
});

describe("demo workspace", () => {
  it("resets to 3 jobs and 15 candidates, and only when it is old enough", async () => {
    const demo = await signUp("Demo", { demo: true });
    const [org] = await asServer((tx) => tx.insert(organizations).values({ name: "Acme Tech Indonesia", slug: DEMO_SLUG, ownerId: demo.id, isDemo: true }).returning());
    const counts = async () => (await admin<{ jobs: number; people: number; scored: number }[]>`select (select count(*)::int from jobs where organization_id = ${org!.id}) jobs, (select count(*)::int from applications where organization_id = ${org!.id}) people, (select count(*)::int from interviews where organization_id = ${org!.id} and final_score is not null) scored`)[0];
    await resetDemo();
    expect(await counts()).toEqual({ jobs: 3, people: 15, scored: 5 });
    await asServer((tx) => tx.delete(applications).where(eq(applications.organizationId, org!.id)));
    await resetDemo({ olderThanHours: 6 });
    expect((await counts())!.people).toBe(0);
    await resetDemo();
    expect((await counts())!.people).toBe(15);
  });
  it("never sends email", async () => {
    const [org] = await asServer((tx) => tx.select().from(organizations).where(eq(organizations.slug, DEMO_SLUG)));
    const application = await createApplication(await createJob(org!.id));
    const use = fakes();
    await screenApplication(application.id, use);
    expect(use.sendInvite).not.toHaveBeenCalled();
    expect((await readApplication(application.id)).status).toBe("INTERVIEW_INVITED");
  });
});
