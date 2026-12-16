import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { asServer, asUser } from "@/lib/db/client";
import { applications, jobs, members, organizations, profiles } from "@/lib/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { admin, createApplication, createJob, signUp } from "./support/fixtures";

type User = Awaited<ReturnType<typeof signUp>>;
let andi: User, bella: User, secret: Awaited<ReturnType<typeof createApplication>>;

beforeAll(async () => {
  [andi, bella] = [await signUp("Andi"), await signUp("Bella")];
  secret = await createApplication(await createJob(bella.organizationId), { status: "COMPLETED" });
  await createApplication(await createJob(andi.organizationId), { status: "COMPLETED" });
});

describe("signup", () => {
  it("creates one organization with the new user as owner", async () => {
    const rows = await asUser(andi.id, (tx) => tx.select({ role: members.role, name: organizations.name }).from(members).innerJoin(organizations, eq(organizations.id, members.organizationId)));
    expect(rows).toEqual([{ role: "OWNER", name: "Tim Andi" }]);
  });
});

describe("tenant isolation in the database", () => {
  it("hides other tenants even when a query has no organization filter", async () => {
    const seen = await asUser(andi.id, (tx) => tx.select({ org: applications.organizationId }).from(applications));
    expect(seen).toEqual([{ org: andi.organizationId }]);
    expect(await asUser(andi.id, (tx) => tx.select().from(profiles).where(eq(profiles.id, bella.id)))).toEqual([]);
  });
  it("ignores updates and deletes aimed at another tenant", async () => {
    expect(await asUser(andi.id, (tx) => tx.update(applications).set({ status: "REJECTED" }).where(eq(applications.id, secret.id)).returning())).toEqual([]);
    expect(await asUser(andi.id, (tx) => tx.delete(jobs).where(eq(jobs.organizationId, bella.organizationId)).returning())).toEqual([]);
  });
  it("rejects a job created inside another tenant", async () => {
    await expect(asUser(andi.id, (tx) => tx.insert(jobs).values({ organizationId: bella.organizationId, title: "Curian", slug: "curian", description: "x" }))).rejects.toThrow();
  });
  it("does not let HR rewrite an AI score", async () => {
    await expect(asUser(bella.id, (tx) => tx.update(applications).set({ cvScore: 100 }).where(eq(applications.id, secret.id)))).rejects.toThrow();
  });
  it("cannot link an application to a job from another tenant", async () => {
    const job = await createJob(bella.organizationId);
    await expect(createApplication({ id: job.id, organizationId: andi.organizationId })).rejects.toThrow();
  });
  it("does not leak the user into the next transaction on the same connection", async () => {
    await asUser(andi.id, async () => undefined);
    const [row] = await asServer((tx) => tx.execute<{ who: string; id: string | null }>(sql`select current_user as who, private.uid()::text as id`));
    expect(row).toEqual({ who: "hirepulse_app", id: null });
  });
});

describe("roles", () => {
  it("lets an owner add an admin, who cannot add others or rename the workspace", async () => {
    const helper = await signUp("Cahya");
    const outsider = await signUp("Dewi");
    await asUser(andi.id, (tx) => tx.insert(members).values({ organizationId: andi.organizationId, userId: helper.id }));
    await expect(asUser(helper.id, (tx) => tx.insert(members).values({ organizationId: andi.organizationId, userId: outsider.id }))).rejects.toThrow();
    expect(await asUser(helper.id, (tx) => tx.update(organizations).set({ name: "Diambil alih" }).where(eq(organizations.id, andi.organizationId)).returning())).toEqual([]);
  });
  it("does not let anyone join a workspace by themselves", async () => {
    await expect(asUser(andi.id, (tx) => tx.insert(members).values({ organizationId: bella.organizationId, userId: andi.id }))).rejects.toThrow();
  });
});

describe("browser roles", () => {
  it.each(["anon", "authenticated"])("%s cannot read any table", async (role) => {
    for (const table of ["applications", "interviews", "jobs", "profiles", "organizations"]) {
      await expect(admin.begin(async (tx) => { await tx.unsafe(`set local role ${role}`); await tx.unsafe(`select * from public.${table}`); })).rejects.toThrow(/permission denied/);
    }
  });
});

describe("resume storage policies", () => {
  const as = (role: string, operation: string, query: string, user?: string) =>
    admin.begin(async (tx) => {
      await tx`select set_config('storage.operation', ${operation}, true), set_config('request.jwt.claims', ${JSON.stringify(user ? { sub: user } : {})}, true)`;
      await tx.unsafe(`set local role ${role}`);
      return tx.unsafe(query);
    });
  const path = (a: { cvStoragePath: string | null }) => a.cvStoragePath!;

  it("accepts an upload only for a fresh, unused ticket", async () => {
    const job = await createJob(andi.organizationId);
    const fresh = await createApplication(job, { status: "DRAFT" });
    const old = await createApplication(job, { status: "DRAFT", createdAt: new Date(Date.now() - 3600_000) });
    const insert = (name: string) => as("anon", "object.upload", `insert into storage.objects (bucket_id, name) values ('resumes', '${name}')`);
    await insert(path(fresh));
    await expect(insert(path(old))).rejects.toThrow(/row-level security/);
    await expect(insert(`${andi.organizationId}/anything.pdf`)).rejects.toThrow(/row-level security/);
  });
  it("lets the worker download during screening, but never list", async () => {
    const processing = await createApplication(await createJob(andi.organizationId));
    const finished = await createApplication(await createJob(andi.organizationId), { status: "NEEDS_REVIEW" });
    await admin`insert into storage.objects (bucket_id, name) values ('resumes', ${path(processing)}), ('resumes', ${path(finished)})`;
    const count = async (operation: string, name: string) => (await as("anon", operation, `select 1 from storage.objects where name = '${name}'`)).length;
    expect(await count("object.get_authenticated", path(processing))).toBe(1);
    expect(await count("object.list", path(processing))).toBe(0);
    expect(await count("object.get_authenticated", path(finished))).toBe(0);
  });
  it("opens a resume for its own team only", async () => {
    const file = await createApplication(await createJob(andi.organizationId), { status: "COMPLETED" });
    await admin`insert into storage.objects (bucket_id, name) values ('resumes', ${path(file)})`;
    const open = async (user: string) => (await as("authenticated", "object.sign", `select 1 from storage.objects where name = '${path(file)}'`, user)).length;
    expect(await open(andi.id)).toBe(1);
    expect(await open(bella.id)).toBe(0);
  });
});

describe("rate limit", () => {
  it("blocks after the limit, separately for each visitor", async () => {
    for (let i = 0; i < 3; i++) await rateLimit("test", "1.1.1.1", 3, 3600);
    await expect(rateLimit("test", "1.1.1.1", 3, 3600)).rejects.toMatchObject({ status: 429 });
    await expect(rateLimit("test", "2.2.2.2", 3, 3600)).resolves.toBeUndefined();
  });
});

it("protects the shared demo account", async () => {
  const demo = await signUp("Demo", { demo: true });
  expect(demo.organizationId).toBe("");
  await expect(admin`update auth.users set encrypted_password = 'baru' where id = ${demo.id}`).rejects.toThrow(/cannot be changed/);
  await expect(admin`update auth.users set email_change = 'x@example.com' where id = ${demo.id}`).rejects.toThrow(/cannot be changed/);
  await admin`update auth.users set encrypted_password = 'baru' where id = ${andi.id}`;
});
