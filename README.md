# HirePulse AI

A multi-tenant applicant tracking system. Candidates apply with a PDF, a background worker scores the resume against the job, and qualified candidates get a private link to a timed, written technical interview. HR reads the results and decides.

**Live demo:** https://hirepulse-ai-orpin.vercel.app (press **Coba demo tanpa daftar**, no account needed)

![Dashboard](docs/dashboard.png)

Built with Next.js 16, TypeScript (strict), Supabase (PostgreSQL, Auth, Storage), Drizzle ORM, the Vercel AI SDK, Tailwind CSS and Vitest. The interface is in Indonesian.

## Try it in two minutes

1. Open the demo and look at **Fajar Nugroho**: a full transcript, an AI scorecard and an integrity report.
2. Open **Halaman karier**, pick a job, press **Isi dengan CV contoh** and send the application.
3. Go back to **Kandidat**. The resume is scored within about a minute.
4. Press **Buat tautan wawancara baru** and take the interview yourself.

The demo workspace is shared and resets itself. All candidates are fictional.

## Architecture

```mermaid
flowchart LR
  C[Candidate] -->|1 form| API[Next.js on Vercel]
  API -->|2 one-time upload path| C
  C -->|3 PDF| S[(Supabase Storage, private)]
  C -->|4 confirm| API
  API -->|5 job| Q{{QStash, or after the response}}
  Q --> W[Worker]
  W -->|read while screening| S
  W -->|structured output| AI[Gemini through the AI SDK]
  W -->|score, invitation| DB[(PostgreSQL)]
  W --> E[Resend]
  C -->|interview link| API
  HR[HR user] -->|session| API
  API -->|SET LOCAL ROLE, row-level security| DB
  Cron[Vercel Cron] -->|daily sweep| W
```

### Application status

```mermaid
stateDiagram-v2
  [*] --> SCREENING: resume uploaded
  SCREENING --> INTERVIEW_INVITED: score at or above the threshold
  SCREENING --> NEEDS_REVIEW: below the threshold, or unreadable PDF
  NEEDS_REVIEW --> INTERVIEW_INVITED: HR invites
  NEEDS_REVIEW --> REJECTED: HR rejects
  INTERVIEW_INVITED --> IN_PROGRESS: candidate starts
  IN_PROGRESS --> COMPLETED: question 5 answered or timed out
  COMPLETED --> REJECTED: HR rejects
```

## Design decisions

**Tenant isolation lives in the database.** Every dashboard query runs in a transaction that switches to a role restricted by row-level security (`asUser` in `src/lib/db/client.ts`). A query that forgets its `where organization_id` still returns only the user's own rows, and `test/security.test.ts` proves it. Composite foreign keys also make it impossible to attach an application to another tenant's job.

**No service-role key.** Supabase's service-role key bypasses every policy, so this project does not use it. The server logs in as `hirepulse_app`, which can only touch this app's tables. Supabase's browser roles have no table access at all.

**Uploads skip the server.** Vercel limits a function body to 4.5 MB and resumes may be 5 MB. The server issues a random one-time path, and a storage policy accepts a file only at that path, only once, for 30 minutes. The worker can read a file only while its application is being processed.

**AI never rejects anyone.** A low score means `NEEDS_REVIEW`, and a person decides. The model is told to ignore personal attributes, and every score shows which engine produced it.

**Prompt injection is expected.** Resume text and answers are cleaned of hidden characters and delimiter tags, wrapped in XML, and declared as data. Phrases that address the model are flagged to HR. The output must match a Zod schema, and the hiring label is computed from the score in code.

**The server owns the clock.** Each question has 180 seconds, measured from a timestamp in PostgreSQL. Refreshing, closing the tab or changing the device clock does not add time. Drafts are saved every five seconds, and a late answer is replaced by the last draft saved in time.

**Jobs are safe to repeat.** Workers claim a row with a short lock and write only if the status has not changed. Two workers on the same resume produce one score and one email.

**Tokens are stored as hashes.** A database leak does not expose working interview links.

### Changes from the original specification

| Specification | Implementation | Reason |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Restricted database role and storage policies | Smaller damage if a secret leaks |
| Upstash Redis rate limiter | Atomic counter in PostgreSQL | One service fewer, and traffic is low |
| `generateObject` | `generateText` with `Output.object` | Recommended form in AI SDK 7, same Zod guarantee |
| Automatic `REJECTED` | `NEEDS_REVIEW` | A person makes the final call |

## What happens without each optional service

| Missing | Behaviour |
| --- | --- |
| `GEMINI_API_KEY` | On Vercel the app tries AI Gateway, which needs a card on the Vercel account. If that fails too, resumes get a labelled keyword score, questions come from a reviewed list, and interviews wait unscored until HR retries |
| `RESEND_API_KEY` | No email. HR copies the interview link from the candidate page |
| QStash keys | Jobs run after the response in the same function, with three attempts. A daily sweep retries anything left over |

## Run it locally

You need Node.js 22, Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development).

```bash
npm install
supabase init && supabase start            # applies supabase/migrations
psql postgres://postgres:postgres@127.0.0.1:54322/postgres \
  -c "alter role hirepulse_app password 'password'"
psql postgres://postgres:postgres@127.0.0.1:54322/postgres \
  -v demo_password="'choose-one'" -f supabase/demo.sql
cp .env.example .env.local                 # add the anon key from `supabase status` and the demo password
npm run dev
```

### Tests

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/hirepulse_test npm test
```

The suite rebuilds a throwaway database from the real migrations, then checks tenant isolation, storage policies, concurrent workers, timer rules and the demo reset. GitHub Actions runs it with the type check, the linter and a build on every push and pull request.

## Project layout

```
src/app            pages, server actions and route handlers
src/lib/ai         model access, prompts, sanitizer, keyword fallback
src/lib/interview  interview state machine
src/lib/pipeline.ts  resume scoring and interview evaluation
src/lib/queue.ts   QStash or after-response execution
src/lib/db         Drizzle schema and the two transaction helpers
supabase/migrations  tables, roles, policies, triggers, storage
test               unit and integration tests
```

## Known limits

- Scanned resumes without a text layer cannot be scored and go to manual review.
- Tab switches and large pastes are hints, not proof of cheating.
- Without QStash, a function crash delays a job until the next daily sweep or until HR presses **Nilai ulang**.

---

Built by [ANDI BACHDAR DD](https://www.linkedin.com/in/andi-bachdar-dd-62084a380) with Claude as a coding assistant. `docs/BELAJAR.md` is a study guide to the code, in Indonesian.
