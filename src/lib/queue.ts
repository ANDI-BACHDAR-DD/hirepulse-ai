import { Client, Receiver } from "@upstash/qstash";
import { after } from "next/server";
import { z } from "zod";
import { appUrl, env } from "./env";
import { AiUnavailableError } from "./ai/model";
import { log } from "./log";
import { evaluateCompletedInterview, MAX_ATTEMPTS, screenApplication } from "./pipeline";

export const jobSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("cv.screen"), id: z.uuid() }),
  z.object({ type: z.literal("interview.evaluate"), id: z.uuid() }),
]);
export type Job = z.infer<typeof jobSchema>;

export const runJob = (job: Job) => (job.type === "cv.screen" ? screenApplication(job.id) : evaluateCompletedInterview(job.id));

async function runWithRetries(job: Job) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await runJob(job);
      return;
    } catch (error) {
      log("warn", "job.failed", { ...job, attempt, error });
      if (error instanceof AiUnavailableError) return;
      if (attempt < MAX_ATTEMPTS) await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

const qstashReady = () => Boolean(env().QSTASH_TOKEN && env().QSTASH_CURRENT_SIGNING_KEY && env().QSTASH_NEXT_SIGNING_KEY);

/**
 * Hands work to the background so the visitor never waits for it.
 * With QStash the job survives a crash and is retried by the queue. Without it, the job runs after the
 * response in the same function. If that function dies, the row stays unfinished and the daily sweep picks it up.
 */
export async function enqueue(job: Job) {
  if (qstashReady()) {
    try {
      const { QSTASH_TOKEN, QSTASH_URL } = env();
      await new Client({ token: QSTASH_TOKEN!, ...(QSTASH_URL && { baseUrl: QSTASH_URL }) }).publishJSON({ url: appUrl("/api/worker"), body: job, retries: MAX_ATTEMPTS - 1 });
      return;
    } catch (error) {
      log("error", "queue.publish_failed", { ...job, error });
    }
  }
  after(() => runWithRetries(job));
}

/** Only QStash knows the signing keys, so nobody else can start a job by calling the worker URL. */
export async function verifyQueueRequest(request: Request, body: string): Promise<boolean> {
  const signature = request.headers.get("upstash-signature");
  if (!qstashReady() || !signature) return false;
  const { QSTASH_CURRENT_SIGNING_KEY, QSTASH_NEXT_SIGNING_KEY } = env();
  return new Receiver({ currentSigningKey: QSTASH_CURRENT_SIGNING_KEY!, nextSigningKey: QSTASH_NEXT_SIGNING_KEY! })
    .verify({ signature, body, url: appUrl("/api/worker") })
    .catch(() => false);
}
