import { boolean, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { CvAnalysis, InterviewVerdict } from "@/lib/ai/schemas";

// Typed mirror of supabase/migrations, which stays the source of truth for constraints and policies.

export const memberRole = pgEnum("member_role", ["OWNER", "ADMIN"]);
export const jobStatus = pgEnum("job_status", ["OPEN", "CLOSED"]);
export const applicationStatus = pgEnum("application_status", [
  "DRAFT", "SCREENING", "NEEDS_REVIEW", "INTERVIEW_INVITED", "IN_PROGRESS", "COMPLETED", "REJECTED",
]);
export const messageSender = pgEnum("message_sender", ["AI", "CANDIDATE"]);
export const emailStatus = pgEnum("email_status", ["NOT_SENT", "SENT", "FAILED"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull(),
  fullName: text("full_name").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: createdAt(),
});

export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  ownerId: uuid("owner_id").notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  demoResetAt: at("demo_reset_at"),
  createdAt: createdAt(),
});

export const members = pgTable("organization_members", {
  id: id(),
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  role: memberRole("role").notNull().default("ADMIN"),
  createdAt: createdAt(),
});

export const jobs = pgTable("jobs", {
  id: id(),
  organizationId: uuid("organization_id").notNull(),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  description: text("description").notNull(),
  location: text("location").notNull().default(""),
  requiredSkills: jsonb("required_skills").$type<string[]>().notNull().default([]),
  passingScore: integer("passing_score").notNull().default(75),
  status: jobStatus("status").notNull().default("OPEN"),
  createdAt: createdAt(),
});

export const applications = pgTable("applications", {
  id: id(),
  organizationId: uuid("organization_id").notNull(),
  jobId: uuid("job_id").notNull(),
  candidateName: text("candidate_name").notNull(),
  candidateEmail: text("candidate_email").notNull(),
  portfolioUrl: text("portfolio_url"),
  cvStoragePath: text("cv_storage_path"),
  cvExtractedText: text("cv_extracted_text"),
  cvScore: integer("cv_score"),
  aiCvAnalysis: jsonb("ai_cv_analysis").$type<CvAnalysis>(),
  status: applicationStatus("status").notNull().default("DRAFT"),
  shortlisted: boolean("shortlisted").notNull().default(false),
  inviteEmail: emailStatus("invite_email").notNull().default("NOT_SENT"),
  attempts: integer("attempts").notNull().default(0),
  lockedUntil: at("locked_until"),
  processingError: text("processing_error"),
  createdAt: createdAt(),
});

export type IntegrityEvent = { type: "tab_hidden" | "large_paste"; at: string; question: number; characters?: number };

export const interviews = pgTable("interviews", {
  id: id(),
  organizationId: uuid("organization_id").notNull(),
  applicationId: uuid("application_id").notNull(),
  accessToken: text("access_token").notNull(),
  expiresAt: at("expires_at").notNull(),
  startedAt: at("started_at"),
  completedAt: at("completed_at"),
  currentQuestion: integer("current_question").notNull().default(0),
  questionStartedAt: at("question_started_at"),
  draftAnswer: text("draft_answer").notNull().default(""),
  finalScore: integer("final_score"),
  aiFinalVerdict: jsonb("ai_final_verdict").$type<InterviewVerdict>(),
  tabSwitchCount: integer("tab_switch_count").notNull().default(0),
  integrityLogs: jsonb("integrity_logs").$type<IntegrityEvent[]>().notNull().default([]),
  attempts: integer("attempts").notNull().default(0),
  lockedUntil: at("locked_until"),
  createdAt: createdAt(),
});

export const interviewMessages = pgTable("interview_messages", {
  id: id(),
  organizationId: uuid("organization_id").notNull(),
  interviewId: uuid("interview_id").notNull(),
  questionNumber: integer("question_number").notNull(),
  sender: messageSender("sender").notNull(),
  content: text("content").notNull(),
  timeTakenSeconds: integer("time_taken_seconds"),
  createdAt: createdAt(),
});

export type ApplicationStatus = (typeof applicationStatus.enumValues)[number];
export type JobRow = typeof jobs.$inferSelect;
export type ApplicationRow = typeof applications.$inferSelect;
export type InterviewRow = typeof interviews.$inferSelect;
