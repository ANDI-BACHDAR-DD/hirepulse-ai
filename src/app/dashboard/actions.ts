"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireWorkspace, WORKSPACE_COOKIE } from "@/lib/auth";
import { asServer, asUser, pgCode } from "@/lib/db/client";
import { applications, interviews, jobs, members, organizations, profiles } from "@/lib/db/schema";
import { resetDemo } from "@/lib/demo/reset";
import { appUrl } from "@/lib/env";
import { AppError, notFound } from "@/lib/errors";
import { fieldErrors, toFailure } from "@/lib/http";
import { issueInvite } from "@/lib/invites";
import { log } from "@/lib/log";
import { enqueue } from "@/lib/queue";
import { rateLimit } from "@/lib/rate-limit";
import { supabaseForUser } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import type { FormState } from "../auth/actions";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; message: string };
const uuid = z.uuid();

/** Server actions are public endpoints. Each one checks the session, then works through row-level security. */
async function run<T>(name: string, work: (context: Awaited<ReturnType<typeof requireWorkspace>>) => Promise<T>): Promise<Result<T>> {
  const context = await requireWorkspace();
  try {
    const data = await work(context);
    revalidatePath("/dashboard", "layout");
    return { ok: true, data };
  } catch (error) {
    const { status, body } = toFailure(error);
    if (status >= 500) log("error", "action.failed", { action: name, error });
    return { ok: false, message: body.error.message };
  }
}

// Jobs ------------------------------------------------------------------------

const jobForm = z.object({
  title: z.string().trim().min(3, "Nama posisi minimal 3 huruf.").max(120, "Nama posisi terlalu panjang."),
  location: z.string().trim().max(80, "Lokasi terlalu panjang."),
  description: z.string().trim().min(40, "Tulis deskripsi minimal 40 huruf supaya AI punya konteks.").max(8000, "Deskripsi terlalu panjang."),
  skills: z.string().transform((s) => [...new Map(s.split(",").map((x) => x.trim()).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()])
    .pipe(z.array(z.string().max(40, "Nama keahlian terlalu panjang.")).min(1, "Tulis minimal satu keahlian.").max(15, "Paling banyak 15 keahlian.")),
  passingScore: z.coerce.number().int().min(0).max(100),
});

export async function saveJob(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { user, workspace } = await requireWorkspace();
  const parsed = jobForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Periksa lagi isian yang ditandai.", fields: fieldErrors(parsed.error) };
  const { skills, ...values } = parsed.data;
  try {
    if (id) {
      // The public address stays the same after a rename, so links already shared keep working.
      const updated = await asUser(user.id, (tx) => tx.update(jobs).set({ ...values, requiredSkills: skills }).where(and(eq(jobs.id, uuid.parse(id)), eq(jobs.organizationId, workspace.id))).returning({ id: jobs.id }));
      if (!updated.length) return { error: "Lowongan tidak ditemukan." };
    } else {
      const base = slugify(values.title, "lowongan");
      const insert = (slug: string) => asUser(user.id, (tx) => tx.insert(jobs).values({ ...values, slug, requiredSkills: skills, organizationId: workspace.id }));
      await insert(base).catch((error: unknown) => {
        if (pgCode(error) !== "23505") throw error;
        return insert(`${base}-${Math.random().toString(36).slice(2, 7)}`);
      });
    }
  } catch (error) {
    log("error", "action.failed", { action: "saveJob", error });
    return { error: "Lowongan belum tersimpan. Coba lagi." };
  }
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/jobs");
}

export const setJobStatus = async (id: string, status: "OPEN" | "CLOSED") =>
  run("setJobStatus", async ({ user, workspace }) => {
    await asUser(user.id, (tx) => tx.update(jobs).set({ status: z.enum(["OPEN", "CLOSED"]).parse(status) }).where(and(eq(jobs.id, uuid.parse(id)), eq(jobs.organizationId, workspace.id))));
  });

// Candidates ------------------------------------------------------------------

export const setShortlisted = async (id: string, shortlisted: boolean) =>
  run("setShortlisted", async ({ user, workspace }) => {
    await asUser(user.id, (tx) => tx.update(applications).set({ shortlisted: z.boolean().parse(shortlisted) }).where(and(eq(applications.id, uuid.parse(id)), eq(applications.organizationId, workspace.id))));
  });

/** Reads through row-level security first. Only a candidate this user can see is ever handed to server-level work. */
async function visibleCandidate(userId: string, organizationId: string, id: string) {
  const [row] = await asUser(userId, (tx) =>
    tx.select({ id: applications.id, organizationId: applications.organizationId, status: applications.status, cvStoragePath: applications.cvStoragePath, cvText: applications.cvExtractedText, interviewId: interviews.id, completedAt: interviews.completedAt, finalScore: interviews.finalScore })
      .from(applications).leftJoin(interviews, eq(interviews.applicationId, applications.id)).where(and(eq(applications.id, uuid.parse(id)), eq(applications.organizationId, organizationId))));
  if (!row) throw notFound("Kandidat");
  return row;
}

export const rejectCandidate = async (id: string) =>
  run("rejectCandidate", async ({ user, workspace }) => {
    const candidate = await visibleCandidate(user.id, workspace.id, id);
    if (candidate.status === "IN_PROGRESS") throw new AppError(409, "IN_PROGRESS", "Kandidat sedang mengerjakan wawancara. Tunggu sampai selesai.");
    await asUser(user.id, (tx) => tx.update(applications).set({ status: "REJECTED", shortlisted: false }).where(eq(applications.id, candidate.id)));
    await asServer((tx) => tx.update(interviews).set({ expiresAt: sql`now()` }).where(and(eq(interviews.applicationId, candidate.id), isNull(interviews.startedAt))));
  });

export const reopenCandidate = async (id: string) =>
  run("reopenCandidate", async ({ user, workspace }) => {
    const candidate = await visibleCandidate(user.id, workspace.id, id);
    await asUser(user.id, (tx) => tx.update(applications).set({ status: candidate.completedAt ? "COMPLETED" : "NEEDS_REVIEW" }).where(and(eq(applications.id, candidate.id), eq(applications.status, "REJECTED"))));
  });

/** The raw token exists only in this answer. Asking again replaces the previous link. */
export const createInterviewLink = async (id: string) =>
  run("createInterviewLink", async ({ user, workspace }) => {
    const candidate = await visibleCandidate(user.id, workspace.id, id);
    if (candidate.status !== "NEEDS_REVIEW" && candidate.status !== "INTERVIEW_INVITED") throw new AppError(409, "NOT_INVITABLE", "Kandidat ini tidak bisa diundang dari status sekarang.");
    const { token, expiresAt } = await asServer((tx) => issueInvite(tx, candidate));
    return { link: appUrl(`/interview/${token}`), expiresAt: expiresAt.toISOString() };
  });

export const retryProcessing = async (id: string) =>
  run("retryProcessing", async ({ user, workspace }) => {
    const candidate = await visibleCandidate(user.id, workspace.id, id);
    await rateLimit("retry", user.id, 20, 3600);
    if (candidate.interviewId && candidate.completedAt) {
      if (candidate.finalScore !== null) return;
      const interviewId = candidate.interviewId;
      await asServer((tx) => tx.update(interviews).set({ attempts: 0 }).where(eq(interviews.id, interviewId)));
      await enqueue({ type: "interview.evaluate", id: interviewId });
    } else if (candidate.status === "SCREENING" || (candidate.status === "NEEDS_REVIEW" && candidate.cvStoragePath)) {
      await asServer((tx) => tx.update(applications).set({ status: "SCREENING", attempts: 0, processingError: null }).where(and(eq(applications.id, candidate.id), eq(applications.status, candidate.status))));
      await enqueue({ type: "cv.screen", id: candidate.id });
    }
  });

// Workspace -------------------------------------------------------------------

function assertOwner(workspace: { role: string; isDemo: boolean }) {
  if (workspace.isDemo) throw new AppError(403, "DEMO", "Pengaturan ruang kerja demo tidak bisa diubah.");
  if (workspace.role !== "OWNER") throw new AppError(403, "FORBIDDEN", "Hanya pemilik ruang kerja yang bisa melakukan ini.");
}

const asFormState = (result: Result<unknown>, success: string): FormState => (result.ok ? { success } : { error: result.message });

export async function renameWorkspace(_: FormState, form: FormData): Promise<FormState> {
  return asFormState(await run("renameWorkspace", async ({ user, workspace }) => {
    assertOwner(workspace);
    const name = z.string().trim().min(2).max(80).safeParse(form.get("workspaceName"));
    if (!name.success) throw new AppError(422, "INVALID_INPUT", "Nama ruang kerja harus 2 sampai 80 huruf.");
    await asUser(user.id, (tx) => tx.update(organizations).set({ name: name.data }).where(eq(organizations.id, workspace.id)));
  }), "Nama ruang kerja tersimpan.");
}

export async function addMember(_: FormState, form: FormData): Promise<FormState> {
  return asFormState(await run("addMember", async ({ user, workspace }) => {
    assertOwner(workspace);
    await rateLimit("add-member", user.id, 20, 3600);
    const email = z.string().trim().toLowerCase().pipe(z.email()).safeParse(form.get("memberEmail"));
    if (!email.success) throw new AppError(422, "INVALID_INPUT", "Alamat email tidak valid.");
    const [person] = await asServer((tx) => tx.select({ id: profiles.id }).from(profiles).where(eq(profiles.email, email.data)));
    if (!person) throw new AppError(404, "NO_ACCOUNT", "Belum ada akun HirePulse dengan email itu. Minta orangnya mendaftar dulu.");
    await asUser(user.id, (tx) => tx.insert(members).values({ organizationId: workspace.id, userId: person.id, role: "ADMIN" })).catch((error: unknown) => {
      throw pgCode(error) === "23505" ? new AppError(409, "ALREADY_MEMBER", "Orang ini sudah menjadi anggota.") : error;
    });
  }), "Anggota ditambahkan sebagai admin.");
}

export const removeMember = async (memberId: string) =>
  run("removeMember", async ({ user, workspace }) => {
    assertOwner(workspace);
    await asUser(user.id, (tx) => tx.delete(members).where(and(eq(members.id, uuid.parse(memberId)), eq(members.organizationId, workspace.id))));
  });

export async function createWorkspace(_: FormState, form: FormData): Promise<FormState> {
  const { user, workspace } = await requireWorkspace();
  if (workspace.isDemo) return { error: "Akun demo tidak bisa membuat ruang kerja. Daftar dulu, gratis." };
  const name = z.string().trim().min(2).max(80).safeParse(form.get("newWorkspace"));
  if (!name.success) return { error: "Nama ruang kerja harus 2 sampai 80 huruf." };
  try {
    await rateLimit("create-workspace", user.id, 5, 86_400);
    const id = await asServer(async (tx) => {
      const [org] = await tx.insert(organizations).values({ name: name.data, slug: `${slugify(name.data, "tim")}-${Math.random().toString(36).slice(2, 8)}`, ownerId: user.id }).returning({ id: organizations.id });
      await tx.insert(members).values({ organizationId: org!.id, userId: user.id, role: "OWNER" });
      return org!.id;
    });
    (await cookies()).set(WORKSPACE_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  } catch (error) {
    return { error: toFailure(error).body.error.message };
  }
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export async function switchWorkspace(form: FormData) {
  // An id the user does not belong to is ignored by requireWorkspace.
  const id = uuid.safeParse(form.get("workspace"));
  if (id.success) (await cookies()).set(WORKSPACE_COOKIE, id.data, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export const resetDemoWorkspace = async () =>
  run("resetDemo", async ({ user, workspace }) => {
    if (!workspace.isDemo) throw new AppError(403, "FORBIDDEN", "Hanya ruang kerja demo yang bisa dikembalikan ke awal.");
    await rateLimit("demo-reset", user.id, 10, 3600);
    const leftovers = await resetDemo();
    if (leftovers.length) await (await supabaseForUser()).storage.from("resumes").remove(leftovers);
  });
