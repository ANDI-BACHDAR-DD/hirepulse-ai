import { z } from "zod";
import { readJson, route } from "@/lib/http";
import { saveProgress, startInterview, submitAnswer } from "@/lib/interview/service";
import { enqueue } from "@/lib/queue";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { hashToken } from "@/lib/tokens";

export const maxDuration = 120;

const token = z.string().max(100);
const question = z.number().int().min(1).max(5);
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), token }),
  z.object({ action: z.literal("answer"), token, question, answer: z.string().max(5000) }),
  z.object({
    action: z.literal("progress"), token, question, draft: z.string().max(5000).optional(),
    events: z.array(z.object({ type: z.enum(["tab_hidden", "large_paste"]), characters: z.number().int().min(0).max(1_000_000).optional() })).max(20),
  }),
]);

export const POST = route("interview.chat", async (request) => {
  const input = await readJson(request, body);
  if (input.action === "progress") {
    await rateLimit("progress", hashToken(input.token), 60, 60);
    await saveProgress(input.token, input);
    return { saved: true };
  }
  // Starting and answering call the AI model, so both the visitor and the interview are limited.
  await rateLimit("interview-ip", clientIp(request.headers), 60, 3600);
  await rateLimit("interview", hashToken(input.token), 20, 600);
  if (input.action === "start") return startInterview(input.token);
  const { view, completedId } = await submitAnswer(input.token, input);
  if (completedId) await enqueue({ type: "interview.evaluate", id: completedId });
  return view;
});
