import { AppError } from "@/lib/errors";
import { route } from "@/lib/http";
import { jobSchema, runJob, verifyQueueRequest } from "@/lib/queue";

export const maxDuration = 120;

/** Called by QStash only. A 5xx answer makes QStash try again. */
export const POST = route("worker", async (request) => {
  const body = await request.text();
  if (!(await verifyQueueRequest(request, body))) throw new AppError(401, "UNAUTHORIZED", "Tanda tangan antrean tidak valid.");
  return { outcome: await runJob(jobSchema.parse(JSON.parse(body))) };
});
