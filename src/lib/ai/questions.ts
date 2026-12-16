import { mentionsSkill } from "./rules";

/** Reviewed questions used when the model is unavailable, so a running interview never stops halfway. */
const BANK: { skill: string; question: string }[] = [
  { skill: "react", question: "Sebuah halaman React terasa lambat setiap kali pengguna mengetik di kolom pencarian. Bagaimana kamu mencari penyebabnya, dan perbaikan apa yang kamu coba lebih dulu?" },
  { skill: "next.js", question: "Kapan kamu memilih Server Component dan kapan Client Component? Beri contoh dari fitur yang pernah kamu buat." },
  { skill: "typescript", question: "Data dari API luar bisa berubah bentuk tanpa pemberitahuan. Bagaimana kamu menjaga agar tipe TypeScript di aplikasimu tetap bisa dipercaya?" },
  { skill: "node.js", question: "API Node.js kamu tiba-tiba menjawab lambat saat pengguna ramai, padahal CPU database rendah. Apa saja yang kamu periksa, dan urutannya bagaimana?" },
  { skill: "postgresql", question: "Sebuah query daftar pesanan butuh 4 detik pada tabel berisi 10 juta baris. Jelaskan langkahmu dari mencari penyebab sampai memastikan perbaikannya berhasil." },
  { skill: "rest api", question: "Klien mengirim ulang permintaan pembayaran karena koneksinya putus. Bagaimana kamu merancang API agar pembayaran tidak tercatat dua kali?" },
  { skill: "docker", question: "Image Docker aplikasimu berukuran 1,8 GB dan build-nya 12 menit. Bagaimana kamu memperkecil ukuran dan mempercepat build?" },
  { skill: "python", question: "Skrip Python harus mengolah file CSV 20 GB di mesin dengan memori 4 GB. Pendekatan apa yang kamu pakai?" },
  { skill: "sql", question: "Jelaskan perbedaan WHERE dan HAVING, lalu ceritakan satu laporan yang pernah kamu buat dengan agregasi dan cara kamu memeriksa angkanya benar." },
  { skill: "aws", question: "Layanan yang kamu kelola di AWS tagihannya naik dua kali lipat bulan ini. Bagaimana kamu mencari sumbernya dan mencegahnya terulang?" },
  { skill: "pandas", question: "Dua sumber data pelanggan punya format tanggal dan ejaan nama yang berbeda. Bagaimana kamu menggabungkannya dan mengukur kualitas hasilnya?" },
];

const GENERAL = [
  "Ceritakan satu bug produksi tersulit yang pernah kamu selesaikan. Apa gejalanya, bagaimana kamu menemukan penyebabnya, dan apa yang kamu ubah supaya tidak terulang?",
  "Pilih satu proyek di CV-mu. Keputusan teknis apa yang paling berpengaruh, dan alternatif apa yang kamu tolak?",
  "Bagaimana kamu memutuskan bagian mana dari kode yang perlu dites lebih dulu saat waktunya terbatas?",
  "Rekan satu tim mengajukan perubahan besar yang menurutmu berisiko. Bagaimana kamu menyampaikan tinjauanmu?",
  "Kalau kamu mulai bekerja di posisi ini besok, apa yang kamu pelajari dan kerjakan di dua minggu pertama?",
];

export function fallbackQuestion(number: number, skills: string[], asked: string[]): string {
  const relevant = BANK.filter((q) => skills.some((s) => mentionsSkill(s, q.skill))).map((q) => q.question);
  // Three questions about the role, then two general ones.
  const ordered = [...relevant.slice(0, 3), ...GENERAL, ...relevant.slice(3)];
  return ordered.filter((q) => !asked.includes(q))[0] ?? GENERAL[(number - 1) % GENERAL.length]!;
}
