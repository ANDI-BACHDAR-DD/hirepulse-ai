import { asc, eq } from "drizzle-orm";
import type { Exchange } from "@/lib/ai/tasks";
import type { Tx } from "@/lib/db/client";
import { interviewMessages } from "@/lib/db/schema";

export type TranscriptEntry = Exchange & { seconds: number | null };

export async function loadExchanges(tx: Tx, interviewId: string): Promise<TranscriptEntry[]> {
  const rows = await tx.select().from(interviewMessages).where(eq(interviewMessages.interviewId, interviewId)).orderBy(asc(interviewMessages.questionNumber));
  return rows
    .filter((r) => r.sender === "AI")
    .map((q) => {
      const answer = rows.find((r) => r.sender === "CANDIDATE" && r.questionNumber === q.questionNumber);
      return { number: q.questionNumber, question: q.content, answer: answer?.content || null, seconds: answer?.timeTakenSeconds ?? null };
    });
}
