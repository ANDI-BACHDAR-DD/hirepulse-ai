import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { route } from "@/lib/http";
import { log } from "@/lib/log";
import { enqueue } from "@/lib/queue";
import { findUnfinishedWork } from "@/lib/sweep";

export const maxDuration = 300;

/** Vercel Cron sends CRON_SECRET as a bearer token. */
export const GET = route("cron.sweep", async (request) => {
  const expected = Buffer.from(`Bearer ${env().CRON_SECRET ?? ""}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  if (!env().CRON_SECRET || expected.length !== given.length || !timingSafeEqual(expected, given)) throw new AppError(401, "UNAUTHORIZED", "Tidak diizinkan.");
  const work = await findUnfinishedWork();
  for (const job of work) await enqueue(job);
  log("info", "cron.sweep", { queued: work.length });
  return { queued: work.length };
});
