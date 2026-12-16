import { eq } from "drizzle-orm";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { asUser } from "@/lib/db/client";
import { applications, interviews } from "@/lib/db/schema";
import { AppError, notFound } from "@/lib/errors";
import { route } from "@/lib/http";

/** Small answer for the dashboard to poll while a resume or an interview is being scored. */
export const GET = route("candidates.status", async (_request, context: RouteContext<"/api/candidates/[id]/status">) => {
  const user = await currentUser();
  if (!user) throw new AppError(401, "UNAUTHORIZED", "Sesi berakhir. Silakan masuk lagi.");
  const id = z.uuid().safeParse((await context.params).id);
  const [row] = id.success
    ? await asUser(user.id, (tx) => tx.select({ status: applications.status, finalScore: interviews.finalScore }).from(applications)
        .leftJoin(interviews, eq(interviews.applicationId, applications.id)).where(eq(applications.id, id.data)))
    : [];
  if (!row) throw notFound("Kandidat");
  return row;
});
