import { eq, isNull, sql } from "drizzle-orm";
import type { Tx } from "./db/client";
import { applications, interviews } from "./db/schema";
import { AppError } from "./errors";
import { hashToken, newToken } from "./tokens";

export const INVITE_HOURS = 48;

/** Creates the interview, or replaces the link of one that has not started. The old link stops working at once. */
export async function issueInvite(tx: Tx, application: { id: string; organizationId: string }, now = new Date()) {
  const token = newToken();
  const expiresAt = new Date(now.getTime() + INVITE_HOURS * 3600_000);
  const saved = await tx
    .insert(interviews)
    .values({ applicationId: application.id, organizationId: application.organizationId, accessToken: hashToken(token), expiresAt })
    .onConflictDoUpdate({
      target: interviews.applicationId,
      set: { accessToken: sql`excluded.access_token`, expiresAt: sql`excluded.expires_at` },
      setWhere: isNull(interviews.startedAt),
    })
    .returning({ id: interviews.id });
  if (!saved.length) throw new AppError(409, "ALREADY_STARTED", "Wawancara ini sudah dimulai, jadi tautannya tidak bisa diganti.");
  await tx.update(applications).set({ status: "INTERVIEW_INVITED", processingError: null }).where(eq(applications.id, application.id));
  return { token, expiresAt };
}
