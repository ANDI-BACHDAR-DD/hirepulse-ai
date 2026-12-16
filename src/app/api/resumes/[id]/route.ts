import { eq } from "drizzle-orm";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { asUser } from "@/lib/db/client";
import { applications } from "@/lib/db/schema";
import { textToPdf } from "@/lib/demo/pdf";
import { AppError, notFound } from "@/lib/errors";
import { route } from "@/lib/http";
import { supabaseForUser } from "@/lib/supabase/server";

/** Row-level security decides whether the candidate is visible, then storage policies check again for the signed URL. */
export const GET = route("resumes.open", async (_request, context: RouteContext<"/api/resumes/[id]">) => {
  const user = await currentUser();
  if (!user) throw new AppError(401, "UNAUTHORIZED", "Sesi berakhir. Silakan masuk lagi.");
  const id = z.uuid().safeParse((await context.params).id);
  const [row] = id.success
    ? await asUser(user.id, (tx) => tx.select({ path: applications.cvStoragePath, text: applications.cvExtractedText }).from(applications).where(eq(applications.id, id.data)))
    : [];
  if (!row) throw notFound("CV");

  // Fictional demo candidates have no uploaded file, so their PDF is drawn from the seeded text.
  if (!row.path) {
    return new Response(Buffer.from(await textToPdf(row.text ?? "")), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=cv.pdf", "Cache-Control": "private, no-store" } });
  }
  const { data, error } = await (await supabaseForUser()).storage.from("resumes").createSignedUrl(row.path, 60);
  if (error) throw notFound("File CV");
  return new Response(null, { status: 302, headers: { Location: data.signedUrl, "Cache-Control": "private, no-store" } });
});
