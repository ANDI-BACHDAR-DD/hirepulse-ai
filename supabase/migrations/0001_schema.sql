-- HirePulse AI: tables, constraints and indexes.
-- Every tenant-owned row carries organization_id, and composite foreign keys
-- make it impossible to attach a row to a parent from another organization.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

create type public.member_role as enum ('OWNER', 'ADMIN');
create type public.job_status as enum ('OPEN', 'CLOSED');
create type public.application_status as enum (
  'DRAFT',              -- upload ticket issued, resume not confirmed yet
  'SCREENING',
  'NEEDS_REVIEW',       -- below the threshold or could not be scored: a human decides
  'INTERVIEW_INVITED',
  'IN_PROGRESS',
  'COMPLETED',
  'REJECTED'
);
create type public.message_sender as enum ('AI', 'CANDIDATE');
create type public.email_status as enum ('NOT_SENT', 'SENT', 'FAILED');

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  full_name  text not null default '',
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 80),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  is_demo    boolean not null default false,
  demo_reset_at timestamptz,
  created_at timestamptz not null default now()
);
create index organizations_owner on public.organizations (owner_id);

create table public.organization_members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.member_role not null default 'ADMIN',
  created_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index organization_members_user on public.organization_members (user_id);

create table public.jobs (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  title           text not null check (char_length(title) between 3 and 120),
  slug            text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description     text not null,
  location        text not null default '',
  required_skills jsonb not null default '[]'::jsonb check (jsonb_typeof(required_skills) = 'array'),
  passing_score   integer not null default 75 check (passing_score between 0 and 100),
  status          public.job_status not null default 'OPEN',
  created_at      timestamptz not null default now(),
  unique (organization_id, slug),
  unique (id, organization_id)
);
create index jobs_org_newest on public.jobs (organization_id, created_at desc);

create table public.applications (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null,
  job_id            uuid not null,
  candidate_name    text not null,
  candidate_email   text not null check (candidate_email = lower(candidate_email)),
  portfolio_url     text,
  cv_storage_path   text unique,
  cv_extracted_text text,
  cv_score          integer check (cv_score between 0 and 100),
  ai_cv_analysis    jsonb,
  status            public.application_status not null default 'DRAFT',
  shortlisted       boolean not null default false,
  invite_email      public.email_status not null default 'NOT_SENT',
  attempts          integer not null default 0,
  locked_until      timestamptz,
  processing_error  text,
  created_at        timestamptz not null default now(),
  foreign key (job_id, organization_id) references public.jobs (id, organization_id) on delete cascade,
  unique (id, organization_id)
);
-- One live application per email per job. Abandoned drafts do not block a retry.
create unique index applications_one_per_job on public.applications (job_id, candidate_email) where status <> 'DRAFT';
create index applications_pipeline on public.applications (organization_id, created_at desc) where status <> 'DRAFT';
create index applications_job on public.applications (job_id);
create index applications_unfinished on public.applications (created_at) where status in ('DRAFT', 'SCREENING');

create table public.interviews (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null,
  application_id      uuid not null unique,
  access_token        text not null unique,  -- SHA-256 of the token; the raw value only exists in the invitation link
  expires_at          timestamptz not null,
  started_at          timestamptz,
  completed_at        timestamptz,
  current_question    integer not null default 0 check (current_question between 0 and 5),
  question_started_at timestamptz,
  draft_answer        text not null default '',
  final_score         integer check (final_score between 0 and 100),
  ai_final_verdict    jsonb,
  tab_switch_count    integer not null default 0,
  integrity_logs      jsonb not null default '[]'::jsonb,
  attempts            integer not null default 0,
  locked_until        timestamptz,
  created_at          timestamptz not null default now(),
  foreign key (application_id, organization_id) references public.applications (id, organization_id) on delete cascade,
  unique (id, organization_id)
);
create index interviews_unscored on public.interviews (created_at) where final_score is null;

create table public.interview_messages (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null,
  interview_id       uuid not null,
  question_number    integer not null check (question_number between 1 and 5),
  sender             public.message_sender not null,
  content            text not null,
  time_taken_seconds integer,
  created_at         timestamptz not null default now(),
  foreign key (interview_id, organization_id) references public.interviews (id, organization_id) on delete cascade,
  -- A double click or a retried request can never store a second answer.
  unique (interview_id, question_number, sender)
);

create table private.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  hits         integer not null default 1,
  primary key (key, window_start)
);

-- Counts one hit and says whether the caller is still within the limit.
create function private.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language sql security definer set search_path = '' as $$
  insert into private.rate_limits as r (key, window_start)
  values (p_key, to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds))
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits <= p_limit;
$$;
