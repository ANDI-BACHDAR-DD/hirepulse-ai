import { and, eq, isNull, sql } from "drizzle-orm";
import { nextQuestion } from "@/lib/ai/tasks";
import { asServer, type Tx } from "@/lib/db/client";
import { applications, interviewMessages, interviews, jobs, organizations, type IntegrityEvent, type InterviewRow } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";
import { hashToken, looksLikeToken } from "@/lib/tokens";
import { loadExchanges } from "./exchanges";

export const QUESTION_COUNT = 5;
export const ANSWER_SECONDS = 180;
/** Covers the network delay between "time is up" in the browser and the answer arriving. */
const GRACE_SECONDS = 8;
/** A candidate who started just before the link expired may still finish. */
const FINISH_MINUTES = 30;
const MAX_LOGGED_EVENTS = 100;

export type InterviewView =
  | { phase: "ready"; candidateName: string; jobTitle: string; organizationName: string; expiresAt: string }
  | { phase: "active"; number: number; question: string; secondsLeft: number; draft: string }
  | { phase: "completed" };

const invalid = () => new AppError(404, "INVALID_TOKEN", "Tautan wawancara ini tidak berlaku. Periksa lagi tautannya atau hubungi HR.");
const expired = () => new AppError(410, "EXPIRED", "Tautan wawancara ini sudah kedaluwarsa. Minta tautan baru ke HR.");

async function findInterview(tx: Tx, token: string, lock = false): Promise<InterviewRow> {
  if (!looksLikeToken(token)) throw invalid();
  const query = tx.select().from(interviews).where(eq(interviews.accessToken, hashToken(token)));
  const [row] = lock ? await query.for("update") : await query;
  if (!row) throw invalid();
  return row;
}

function assertUsable(row: InterviewRow, now: Date) {
  if (row.completedAt || row.expiresAt > now) return;
  const stillFinishing = row.startedAt && now.getTime() - row.startedAt.getTime() < FINISH_MINUTES * 60_000;
  if (!stillFinishing) throw expired();
}

const elapsedSeconds = (row: InterviewRow, now: Date) => (row.questionStartedAt ? (now.getTime() - row.questionStartedAt.getTime()) / 1000 : 0);

export type InterviewDeps = { ask: typeof nextQuestion };
const defaults: InterviewDeps = { ask: nextQuestion };

/** Writes the current question if it does not exist yet, then starts its timer. The timer never includes the time AI needs to write. */
async function openQuestion(row: InterviewRow, deps: InterviewDeps): Promise<InterviewView> {
  const number = row.currentQuestion;
  const context = await asServer(async (tx) => {
    const [source] = await tx
      .select({ cv: applications.cvExtractedText, title: jobs.title, description: jobs.description, requiredSkills: jobs.requiredSkills })
      .from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).where(eq(applications.id, row.applicationId));
    return { source: source!, exchanges: await loadExchanges(tx, row.id) };
  });

  if (!context.exchanges.some((e) => e.number === number)) {
    const content = await deps.ask(number, context.source, context.source.cv ?? "", context.exchanges);
    await asServer((tx) =>
      tx.insert(interviewMessages).values({ organizationId: row.organizationId, interviewId: row.id, questionNumber: number, sender: "AI", content }).onConflictDoNothing(),
    );
  }

  return asServer(async (tx) => {
    const now = new Date();
    await tx.update(interviews).set({ questionStartedAt: now })
      .where(and(eq(interviews.id, row.id), eq(interviews.currentQuestion, number), isNull(interviews.questionStartedAt)));
    const [fresh] = await tx.select().from(interviews).where(eq(interviews.id, row.id));
    if (fresh!.completedAt) return { phase: "completed" };
    const question = (await loadExchanges(tx, row.id)).find((e) => e.number === fresh!.currentQuestion);
    if (!question) throw new AppError(409, "OUT_OF_SYNC", "Wawancara terbuka di tab lain. Muat ulang halaman ini.");
    return {
      phase: "active", number: question.number, question: question.question, draft: fresh!.draftAnswer,
      secondsLeft: Math.max(0, Math.ceil(ANSWER_SECONDS - elapsedSeconds(fresh!, now))),
    };
  });
}

/** Where the interview stands now. Refreshing the page, or coming back later, always lands here. */
export async function getInterview(token: string, deps = defaults, now = new Date()): Promise<InterviewView> {
  const { row, info } = await asServer(async (tx) => {
    const found = await findInterview(tx, token);
    const [details] = await tx
      .select({ candidateName: applications.candidateName, jobTitle: jobs.title, organizationName: organizations.name })
      .from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).innerJoin(organizations, eq(organizations.id, jobs.organizationId))
      .where(eq(applications.id, found.applicationId));
    return { row: found, info: details! };
  });
  if (row.completedAt) return { phase: "completed" };
  assertUsable(row, now);
  if (!row.startedAt) return { phase: "ready", ...info, expiresAt: row.expiresAt.toISOString() };
  // The tab was closed until time ran out: keep the last saved draft as the answer and move on.
  if (row.questionStartedAt && elapsedSeconds(row, now) > ANSWER_SECONDS + GRACE_SECONDS) {
    return (await submitAnswer(token, { question: row.currentQuestion, answer: row.draftAnswer }, deps, now)).view;
  }
  return openQuestion(row, deps);
}

export async function startInterview(token: string, deps = defaults, now = new Date()): Promise<InterviewView> {
  const row = await asServer(async (tx) => {
    const found = await findInterview(tx, token, true);
    if (found.completedAt) throw new AppError(410, "COMPLETED", "Wawancara ini sudah selesai.");
    assertUsable(found, now);
    if (found.startedAt) return found;
    await tx.update(applications).set({ status: "IN_PROGRESS" }).where(eq(applications.id, found.applicationId));
    const [started] = await tx.update(interviews).set({ startedAt: now, currentQuestion: 1 }).where(eq(interviews.id, found.id)).returning();
    return started!;
  });
  return openQuestion(row, deps);
}

/** The server's clock decides whether an answer is on time. The browser's countdown is only a display. */
export async function submitAnswer(
  token: string,
  input: { question: number; answer: string },
  deps = defaults,
  now = new Date(),
): Promise<{ view: InterviewView; completedId?: string }> {
  const result = await asServer(async (tx) => {
    const row = await findInterview(tx, token, true);
    if (row.completedAt) return { row, completed: false };
    assertUsable(row, now);
    if (!row.startedAt || input.question > row.currentQuestion) throw new AppError(409, "OUT_OF_SYNC", "Urutan pertanyaan tidak cocok. Muat ulang halaman ini.");
    // A repeated request for a question that is already stored changes nothing.
    if (input.question < row.currentQuestion || !row.questionStartedAt) return { row, completed: false };

    const elapsed = elapsedSeconds(row, now);
    const late = elapsed > ANSWER_SECONDS + GRACE_SECONDS;
    await tx.insert(interviewMessages).values({
      organizationId: row.organizationId, interviewId: row.id, questionNumber: row.currentQuestion, sender: "CANDIDATE",
      content: (late ? row.draftAnswer : input.answer).trim(),
      timeTakenSeconds: Math.min(ANSWER_SECONDS, Math.max(0, Math.round(elapsed))),
    });

    const last = row.currentQuestion === QUESTION_COUNT;
    const [next] = await tx.update(interviews)
      .set(last ? { completedAt: now, draftAnswer: "" } : { currentQuestion: row.currentQuestion + 1, questionStartedAt: null, draftAnswer: "" })
      .where(eq(interviews.id, row.id)).returning();
    if (last) await tx.update(applications).set({ status: "COMPLETED" }).where(eq(applications.id, row.applicationId));
    return { row: next!, completed: last };
  });
  if (result.row.completedAt) return { view: { phase: "completed" }, ...(result.completed && { completedId: result.row.id }) };
  return { view: await openQuestion(result.row, deps) };
}

export type ProgressInput = { question: number; draft?: string | undefined; events: { type: IntegrityEvent["type"]; characters?: number | undefined }[] };

/** Autosaved draft plus integrity signals. Only the length of a paste is stored, never its content. */
export async function saveProgress(token: string, input: ProgressInput, now = new Date()): Promise<void> {
  await asServer(async (tx) => {
    const row = await findInterview(tx, token, true);
    if (row.completedAt || !row.startedAt || row.currentQuestion !== input.question) return;
    const onTime = elapsedSeconds(row, now) <= ANSWER_SECONDS + GRACE_SECONDS;
    const events: IntegrityEvent[] = input.events.map((e) => ({ type: e.type, at: now.toISOString(), question: input.question, ...(e.characters !== undefined && { characters: e.characters }) }));
    const switches = events.filter((e) => e.type === "tab_hidden").length;
    await tx.update(interviews).set({
      ...(input.draft !== undefined && onTime && { draftAnswer: input.draft }),
      ...(events.length && {
        tabSwitchCount: sql`${interviews.tabSwitchCount} + ${switches}`,
        integrityLogs: [...row.integrityLogs, ...events].slice(-MAX_LOGGED_EVENTS),
      }),
    }).where(eq(interviews.id, row.id));
  });
}
