import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { gateway, generateText, Output, type LanguageModel } from "ai";
import type { z } from "zod";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

/**
 * Two ways to reach a model:
 * 1. GEMINI_API_KEY, straight to Google.
 * 2. Vercel AI Gateway. On Vercel it signs in with the deployment's own OIDC token, so no key is stored,
 *    but Vercel only activates the free credit once a card is on the account.
 */
function availableModels(): { model: LanguageModel; engine: string }[] {
  const { GEMINI_API_KEY, AI_GATEWAY_API_KEY, AI_MODEL } = env();
  if (GEMINI_API_KEY) {
    const google = createGoogleGenerativeAI({ apiKey: GEMINI_API_KEY });
    return AI_MODEL.map((name) => ({ model: google(name), engine: name }));
  }
  if (AI_GATEWAY_API_KEY || process.env.VERCEL) return AI_MODEL.map((name) => ({ model: gateway(`google/${name}`), engine: name }));
  return [];
}

export class AiUnavailableError extends Error {}

/** The model must answer in the shape of `schema`. An answer that does not fit counts as a failure, and the next model is tried. */
export async function askModel<T>(options: { schema: z.ZodType<T>; system: string; prompt: string; timeoutMs?: number }): Promise<{ output: T; engine: string }> {
  // One deadline for all attempts together, because a candidate may be waiting for the next question.
  const deadline = AbortSignal.timeout(options.timeoutMs ?? 30_000);
  let failure: unknown = new AiUnavailableError("No AI model is configured");
  for (const { model, engine } of availableModels()) {
    try {
      const { output } = await generateText({
        model,
        output: Output.object({ schema: options.schema }),
        instructions: options.system,
        prompt: options.prompt,
        maxRetries: 1,
        abortSignal: deadline,
      });
      return { output, engine };
    } catch (error) {
      failure = error;
      log("warn", "ai.model_failed", { engine, error });
      if (deadline.aborted) break;
    }
  }
  throw failure;
}
