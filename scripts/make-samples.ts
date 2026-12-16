import { mkdirSync, writeFileSync } from "node:fs";
import { demoCvText, type DemoCandidate } from "../src/lib/demo/data";
import { textToPdf } from "../src/lib/demo/pdf";

// Fictional resumes for "Isi dengan CV contoh" on the public demo jobs. Run with: npx tsx scripts/make-samples.ts
const base = { name: "Pelamar Contoh", daysAgo: 0, status: "SCREENING", score: 0, matched: [], years: 0, summary: "" } as const;
const samples: Record<string, Pick<DemoCandidate, "job" | "profile" | "experience" | "education" | "skills">> = {
  "backend-engineer-nodejs": {
    job: "be", profile: "Backend engineer yang membangun API dengan Node.js dan TypeScript.",
    experience: [["Backend Engineer", "Pasar Segar", 2023, null, "Membuat REST API pesanan dengan Node.js, TypeScript, dan PostgreSQL untuk 120 toko. Waktu jawab daftar pesanan turun dari 900 ms menjadi 70 ms."], ["Junior Developer", "Kodeku", 2022, 2023, "Menyiapkan Docker untuk pengembangan dan menulis tes API."]],
    education: "S1 Informatika, 2018 - 2022", skills: ["Node.js", "TypeScript", "PostgreSQL", "REST API", "Docker"],
  },
  "frontend-developer-react": {
    job: "fe", profile: "Frontend developer yang membangun aplikasi web cepat dan mudah dipakai.",
    experience: [["Frontend Developer", "Kelas Pintar", 2023, null, "Membangun aplikasi belajar dengan React, Next.js, dan TypeScript. Skor aksesibilitas naik dari 71 menjadi 98."], ["Web Developer", "Rupa Digital", 2021, 2023, "Membuat situs klien dengan React dan Tailwind CSS."]],
    education: "S1 Teknik Informatika, 2017 - 2021", skills: ["React", "TypeScript", "Next.js", "Tailwind CSS", "Accessibility"],
  },
  "data-analyst": {
    job: "da", profile: "Data analyst yang membantu tim produk membaca angka.",
    experience: [["Data Analyst", "Antar Makan", 2022, null, "Menulis SQL untuk metrik harian dan membuat dashboard yang dipakai tim operasional. Merancang 11 uji A/B."], ["Analyst Intern", "Riset Nusantara", 2021, 2022, "Membersihkan data survei dengan Python dan pandas."]],
    education: "S1 Statistika, 2017 - 2021", skills: ["SQL", "Python", "pandas", "Dashboard", "Statistika"],
  },
};

mkdirSync("public/samples", { recursive: true });
for (const [slug, sample] of Object.entries(samples)) writeFileSync(`public/samples/${slug}.pdf`, await textToPdf(demoCvText({ ...base, ...sample, matched: [] })));
