import { RULES_ENGINE, type CvAnalysis } from "./schemas";

const ALIASES: Record<string, string[]> = {
  javascript: ["js", "ecmascript"],
  typescript: ["ts"],
  "node.js": ["node", "nodejs"],
  "next.js": ["nextjs"],
  react: ["reactjs", "react.js"],
  postgresql: ["postgres", "psql"],
  kubernetes: ["k8s"],
  golang: ["go"],
  go: ["golang"],
  "ci/cd": ["github actions", "gitlab ci", "jenkins", "continuous integration"],
  "rest api": ["restful", "rest apis"],
  aws: ["amazon web services"],
  "machine learning": ["scikit-learn", "tensorflow", "pytorch"],
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-term match that also works for names such as "C++", "Node.js" and "CI/CD". */
export function mentionsSkill(text: string, skill: string): boolean {
  const name = skill.trim().toLowerCase();
  const haystack = text.toLowerCase();
  return [name, ...(ALIASES[name] ?? [])].some((term) => new RegExp(`(^|[^a-z0-9+#])${escape(term)}($|[^a-z0-9+#])`).test(haystack));
}

const EDUCATION = /^\s*(pendidikan|riwayat pendidikan|education)\b/i;
const OTHER_SECTION = /^\s*(pengalaman|riwayat pekerjaan|work|experience|employment|keahlian|skills?|proyek|projects?|sertifik|certific|organisasi|bahasa|languages?|profil|profile|summary)\b/i;

/** Years spent studying are not work experience, so that part of the resume is left out. */
function withoutEducation(text: string): string {
  let studying = false;
  return text.split("\n").filter((line) => {
    if (EDUCATION.test(line)) studying = true;
    else if (OTHER_SECTION.test(line)) studying = false;
    return !studying && !/\b(universitas|university|politeknik|institut|sarjana|bachelor|master of|S1|S2|D3|D4|SMA|SMK)\b/.test(line.replace(/\b(Universitas|University|Politeknik|Institut|Sarjana|Bachelor|Master)\b/g, (w) => w.toLowerCase()));
  }).join("\n");
}

/** Uses "5 tahun pengalaman" when stated, otherwise adds up the year ranges without counting overlaps twice. */
export function estimateYears(text: string, now = new Date()): number {
  const stated = [...text.matchAll(/(\d{1,2})\s*\+?\s*(?:tahun|years?)\s+(?:pengalaman|of experience|experience)/gi)].map((m) => Number(m[1]));
  if (stated.length) return Math.min(50, Math.max(...stated));

  const thisYear = now.getFullYear();
  const years = new Set<number>();
  for (const m of withoutEducation(text).matchAll(/\b(20\d{2}|19\d{2})\s*(?:-|–|—|sampai|to|hingga)\s*(20\d{2}|19\d{2}|sekarang|present|now|saat ini)/gi)) {
    const from = Number(m[1]);
    const to = /^\d/.test(m[2]!) ? Number(m[2]) : thisYear;
    for (let y = from; y < to && y <= thisYear && years.size < 50; y++) years.add(y);
  }
  return years.size;
}

/**
 * Keyword scoring for when no AI model is available: 80 points for coverage of the
 * required skills, 20 for experience (full marks at three years). It is transparent and
 * repeatable, but it cannot judge context, so the dashboard labels these scores.
 */
export function scoreByRules(cvText: string, requiredSkills: string[], now = new Date()): CvAnalysis {
  const matched = requiredSkills.filter((s) => mentionsSkill(cvText, s));
  const missing = requiredSkills.filter((s) => !matched.includes(s));
  const years = estimateYears(cvText, now);
  const coverage = requiredSkills.length ? matched.length / requiredSkills.length : 0.5;
  return {
    score: Math.round(coverage * 80 + (Math.min(years, 3) / 3) * 20),
    matched_skills: matched,
    missing_skills: missing,
    experience_years: years,
    summary: `CV menyebut ${matched.length} dari ${requiredSkills.length} keahlian yang diminta. Perkiraan pengalaman ${years} tahun. Skor dihitung dari kata kunci, bukan oleh AI.`,
    red_flags: [],
    engine: RULES_ENGINE,
  };
}
