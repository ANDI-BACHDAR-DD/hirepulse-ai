process.env.DATABASE_URL = (process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/hirepulse_test").replace(/\/\/[^@]*@/, "//hirepulse_app:test@");
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
for (const key of ["GEMINI_API_KEY", "AI_GATEWAY_API_KEY", "RESEND_API_KEY", "QSTASH_TOKEN", "VERCEL"]) delete process.env[key];
