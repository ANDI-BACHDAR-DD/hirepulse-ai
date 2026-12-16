import { z } from "zod";

const score = z.number().int().min(0).max(100);
const list = (what: string, max = 12) => z.array(z.string()).max(max).describe(what);

/** What the model must return for a resume. */
export const cvAnalysisSchema = z.object({
  score: score.describe("Kecocokan CV dengan lowongan, 0 sampai 100"),
  matched_skills: list("Keahlian yang diminta dan terbukti di CV"),
  missing_skills: list("Keahlian yang diminta tetapi tidak terlihat di CV"),
  experience_years: z.number().min(0).max(50).describe("Perkiraan total tahun pengalaman kerja yang relevan"),
  summary: z.string().describe("Ringkasan dua atau tiga kalimat untuk HR, bahasa Indonesia"),
  red_flags: list("Hal yang perlu ditanyakan HR. Kosongkan jika tidak ada", 6),
});

export const questionSchema = z.object({
  question: z.string().min(10).describe("Satu pertanyaan wawancara teknis, bahasa Indonesia, paling banyak 60 kata"),
});

export const verdictSchema = z.object({
  final_score: score,
  verdict: z.enum(["STRONG_HIRE", "HIRE", "NO_HIRE"]),
  technical_strengths: list("Kekuatan teknis yang terlihat dari jawaban", 6),
  areas_for_improvement: list("Hal yang perlu diperkuat", 6),
  detailed_feedback: z.string().describe("Alasan penilaian, satu atau dua paragraf, bahasa Indonesia"),
});

/** `engine` records who produced the result, and the dashboard shows it. */
export type CvAnalysis = z.infer<typeof cvAnalysisSchema> & { engine: string };
export type InterviewVerdict = z.infer<typeof verdictSchema> & { engine: string };

export const RULES_ENGINE = "keyword-rules";
