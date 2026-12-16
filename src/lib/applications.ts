import { randomUUID } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { asServer, pgCode } from "./db/client";
import { applications, jobs } from "./db/schema";
import { AppError, notFound } from "./errors";

const webUrl = z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: "Tulis alamat lengkap, diawali https://" });

export const applicationInput = z.object({
  jobId: z.uuid(),
  name: z.string().trim().min(2, "Nama minimal 2 huruf.").max(100, "Nama terlalu panjang."),
  email: z.string().trim().toLowerCase().max(200).pipe(z.email("Alamat email tidak valid.")),
  portfolioUrl: z.string().trim().max(300).pipe(z.union([z.literal(""), webUrl])).default(""),
  consent: z.literal(true, "Centang persetujuan ini untuk melanjutkan."),
});
export type ApplicationInput = z.infer<typeof applicationInput>;

const duplicate = () => new AppError(409, "ALREADY_APPLIED", "Email ini sudah dipakai melamar posisi ini.", { email: "Email ini sudah dipakai melamar posisi ini." });

/** Step 1: save the form and issue a one-time upload path. The PDF itself goes from the browser straight to storage. */
export async function createDraft(input: ApplicationInput) {
  return asServer(async (tx) => {
    const [job] = await tx.select().from(jobs).where(and(eq(jobs.id, input.jobId), eq(jobs.status, "OPEN")));
    if (!job) throw new AppError(404, "JOB_CLOSED", "Lowongan ini sudah ditutup.");
    const [existing] = await tx.select({ id: applications.id }).from(applications)
      .where(and(eq(applications.jobId, job.id), eq(applications.candidateEmail, input.email), ne(applications.status, "DRAFT")));
    if (existing) throw duplicate();
    const id = randomUUID();
    const path = `${job.organizationId}/${id}/${randomUUID()}.pdf`;
    await tx.insert(applications).values({
      id, organizationId: job.organizationId, jobId: job.id, candidateName: input.name, candidateEmail: input.email,
      portfolioUrl: input.portfolioUrl || null, cvStoragePath: path,
    });
    return { applicationId: id, path };
  });
}

/** Step 2: the file has arrived, so the application becomes visible to HR and can be scored. Returns false if this was already done. */
export async function confirmUpload(applicationId: string, path: string): Promise<boolean> {
  try {
    return await asServer(async (tx) => {
      const [row] = await tx.select().from(applications).where(and(eq(applications.id, applicationId), eq(applications.cvStoragePath, path))).for("update");
      if (!row) throw notFound("Lamaran");
      if (row.status !== "DRAFT") return false;
      const [file] = await tx.execute<{ ok: boolean }>(sql`select private.resume_uploaded(${path}) as ok`);
      if (!file?.ok) throw new AppError(409, "NO_FILE", "File CV belum terunggah. Coba kirim sekali lagi.");
      await tx.update(applications).set({ status: "SCREENING" }).where(eq(applications.id, row.id));
      return true;
    });
  } catch (error) {
    if (pgCode(error) === "23505") throw duplicate();
    throw error;
  }
}
