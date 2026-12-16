import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { gateway, generateText, Output, type LanguageModel } from "ai";
import type { z } from "zod";
import { env } from "@/lib/env";

/**
 * Two ways to reach a model:
 * 1. GEMINI_API_KEY, straight to Google.
 * 2. Vercel AI Gateway. On Vercel it signs in with the deployment's own OIDC token, so no key is stored,
 *    but Vercel only activates the free credit once a card is on the account.
 */
function pickModel(): { model: LanguageModel; engine: string } | null {
  const { GEMINI_API_KEY, AI_GATEWAY_API_KEY, AI_MODEL } = env();
  if (GEMINI_API_KEY) return { model: createGoogleGenerativeAI({ apiKey: GEMINI_API_KEY })(AI_MODEL), engine: AI_MODEL };
  if (AI_GATEWAY_API_KEY || process.env.VERCEL) return { model: gateway(`google/${AI_MODEL}`), engine: AI_MODEL };
  return null;
}

export class AiUnavailableError extends Error {}

/** The model must answer in the shape of `schema`. An answer that does not fit counts as a failure. */
export async function askModel<T>(options: { schema: z.ZodType<T>; system: string; prompt: string; timeoutMs?: number }): Promise<{ output: T; engine: string }> {
  const picked = pickModel();
  if (!picked) throw new AiUnavailableError("No AI model is configured");
  const { output } = await generateText({
    model: picked.model,
    output: Output.object({ schema: options.schema }),
    instructions: options.system,
    prompt: options.prompt,
    temperature: 0.2,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
  });
  return { output, engine: picked.engine };
}
