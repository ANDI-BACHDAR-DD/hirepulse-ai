import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { eq } from "drizzle-orm";
import type { CvAnalysis } from "@/lib/ai/schemas";
import { asServer } from "@/lib/db/client";
import { applications, jobs, members, organizations } from "@/lib/db/schema";

export const admin = postgres(process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/hirepulse_test", { max: 2, onnotice: () => {} });

export async function signUp(name: string, appMeta: object = {}) {
  const id = randomUUID();
  await admin`insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values (${id}, ${`${name}-${id.slice(0, 8)}@example.com`}, ${admin.json({ full_name: name })}, ${admin.json(appMeta as never)})`;
  const [org] = await asServer((tx) => tx.select({ id: organizations.id, slug: organizations.slug }).from(members).innerJoin(organizations, eq(organizations.id, members.organizationId)).where(eq(members.userId, id)));
  return { id, organizationId: org?.id ?? "", slug: org?.slug ?? "" };
}

export async function createJob(organizationId: string, values: Partial<typeof jobs.$inferInsert> = {}) {
  const [job] = await asServer((tx) => tx.insert(jobs).values({ organizationId, title: "Backend Engineer", slug: `backend-${randomUUID().slice(0, 8)}`, description: "Membuat API", requiredSkills: ["Node.js", "PostgreSQL"], ...values }).returning());
  return job!;
}

export async function createApplication(job: { id: string; organizationId: string }, values: Partial<typeof applications.$inferInsert> = {}) {
  const id = randomUUID();
  const [row] = await asServer((tx) => tx.insert(applications).values({ id, organizationId: job.organizationId, jobId: job.id, candidateName: "Budi", candidateEmail: `${id}@example.com`, cvStoragePath: `${job.organizationId}/${id}/cv.pdf`, status: "SCREENING", ...values }).returning());
  return row!;
}

export const readApplication = async (id: string) => (await asServer((tx) => tx.select().from(applications).where(eq(applications.id, id))))[0]!;

export const analysis = (score: number): CvAnalysis => ({ score, matched_skills: [], missing_skills: [], experience_years: 2, summary: "Ringkasan", red_flags: [], engine: "test" });
