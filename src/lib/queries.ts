import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { asServer, asUser } from "./db/client";
import { applications, applicationStatus, interviews, jobs, members, organizations, profiles, type ApplicationStatus } from "./db/schema";
import { loadExchanges } from "./interview/exchanges";

// Dashboard reads run as the user, so row-level security applies on top of the organization filter.

export const getMetrics = (userId: string, organizationId: string) =>
  asUser(userId, async (tx) => {
    const [row] = await tx
      .select({
        applicants: count(applications.id),
        averageScore: sql<number | null>`round(avg(${applications.cvScore}))::int`,
        invited: sql<number>`count(${interviews.id})::int`,
        finished: sql<number>`count(${interviews.completedAt})::int`,
        shortlisted: sql<number>`(count(*) filter (where ${applications.shortlisted}))::int`,
        toReview: sql<number>`(count(*) filter (where ${applications.status} = 'NEEDS_REVIEW'))::int`,
      })
      .from(applications).leftJoin(interviews, eq(interviews.applicationId, applications.id))
      .where(eq(applications.organizationId, organizationId));
    return row!;
  });

export const listJobs = (userId: string, organizationId: string) =>
  asUser(userId, (tx) =>
    tx.select({ job: jobs, applicants: count(applications.id) }).from(jobs)
      .leftJoin(applications, eq(applications.jobId, jobs.id))
      .where(eq(jobs.organizationId, organizationId)).groupBy(jobs.id).orderBy(asc(jobs.status), desc(jobs.createdAt)),
  );

export const getJob = (userId: string, organizationId: string, id: string) =>
  asUser(userId, async (tx) => (await tx.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.organizationId, organizationId))))[0]);

export type CandidateFilters = { q?: string | undefined; job?: string | undefined; status?: string | undefined };

export const isStatus = (value: string | undefined): value is ApplicationStatus => applicationStatus.enumValues.includes(value as ApplicationStatus);

export const listCandidates = (userId: string, organizationId: string, filters: CandidateFilters = {}, limit = 200) => {
  const where: (SQL | undefined)[] = [eq(applications.organizationId, organizationId)];
  if (filters.job) where.push(eq(applications.jobId, filters.job));
  if (filters.status === "SHORTLISTED") where.push(eq(applications.shortlisted, true));
  else if (isStatus(filters.status)) where.push(eq(applications.status, filters.status));
  if (filters.q) {
    const pattern = `%${filters.q.replace(/[\\%_]/g, "\\$&")}%`;
    where.push(or(ilike(applications.candidateName, pattern), ilike(applications.candidateEmail, pattern)));
  }
  return asUser(userId, (tx) =>
    tx.select({
      id: applications.id, name: applications.candidateName, email: applications.candidateEmail, status: applications.status, shortlisted: applications.shortlisted,
      cvScore: applications.cvScore, finalScore: interviews.finalScore, createdAt: applications.createdAt, jobId: jobs.id, jobTitle: jobs.title, passingScore: jobs.passingScore,
    }).from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).leftJoin(interviews, eq(interviews.applicationId, applications.id))
      .where(and(...where)).orderBy(desc(applications.createdAt)).limit(limit),
  );
};

export const getCandidate = (userId: string, organizationId: string, id: string) =>
  asUser(userId, async (tx) => {
    const [row] = await tx.select({ application: applications, job: jobs, interview: interviews }).from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId)).leftJoin(interviews, eq(interviews.applicationId, applications.id))
      .where(and(eq(applications.id, id), eq(applications.organizationId, organizationId)));
    return row && { ...row, transcript: row.interview ? await loadExchanges(tx, row.interview.id) : [] };
  });

export const listMembers = (userId: string, organizationId: string) =>
  asUser(userId, (tx) =>
    tx.select({ id: members.id, role: members.role, name: profiles.fullName, email: profiles.email }).from(members)
      .innerJoin(profiles, eq(profiles.id, members.userId)).where(eq(members.organizationId, organizationId)).orderBy(desc(members.role), asc(profiles.fullName)),
  );

// Public pages. Only the columns a visitor may see are selected: never the passing score.
const publicJob = { id: jobs.id, title: jobs.title, slug: jobs.slug, description: jobs.description, location: jobs.location, skills: jobs.requiredSkills, createdAt: jobs.createdAt };

export const getPublicBoard = (orgSlug: string) =>
  asServer(async (tx) => {
    const [organization] = await tx.select({ id: organizations.id, name: organizations.name, slug: organizations.slug, isDemo: organizations.isDemo }).from(organizations).where(eq(organizations.slug, orgSlug));
    if (!organization) return null;
    const open = await tx.select(publicJob).from(jobs).where(and(eq(jobs.organizationId, organization.id), eq(jobs.status, "OPEN"))).orderBy(desc(jobs.createdAt));
    return { organization, jobs: open };
  });

export const getPublicJob = (orgSlug: string, jobSlug: string) =>
  asServer(async (tx) => {
    const [row] = await tx.select({ ...publicJob, status: jobs.status, organizationName: organizations.name, organizationSlug: organizations.slug, isDemo: organizations.isDemo })
      .from(jobs).innerJoin(organizations, eq(organizations.id, jobs.organizationId)).where(and(eq(organizations.slug, orgSlug), eq(jobs.slug, jobSlug)));
    return row ?? null;
  });
