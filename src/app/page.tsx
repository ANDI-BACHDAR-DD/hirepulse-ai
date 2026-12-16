import Link from "next/link";
import { DemoButton } from "@/components/auth-forms";
import { Logo } from "@/components/logo";
import { ThresholdDemo } from "@/components/public/threshold-demo";
import { Button } from "@/components/ui/button";
import { demoCandidates, demoQuestions } from "@/lib/demo/data";
import { DEMO_SLUG } from "@/lib/demo/reset";

const steps = [
  ["Kandidat melamar", "Cukup nama, email, dan PDF. File langsung masuk penyimpanan privat, tidak lewat email siapa pun."],
  ["AI membaca CV", "Gemini membandingkan CV dengan keahlian yang kamu minta, lalu menulis alasan di balik skornya."],
  ["AI mewawancarai", "Kandidat di atas batas menerima tautan pribadi. AI menyusun lima pertanyaan dari CV mereka, lalu menilai jawabannya."],
  ["HR memutuskan", "Transkrip, skor, dan catatan integritas ada di satu halaman. Tidak ada kandidat yang ditolak otomatis."],
] as const;

export default function HomePage() {
  const sample = demoCandidates.find((c) => c.name === "Raka Mahendra")!;
  const [answer, seconds] = sample.interview!.answers[3]!;
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <nav aria-label="Utama" className="-mr-4 flex sm:-mr-5">
          <Button asChild variant="ghost" className="px-4 sm:px-5"><a href="#tentang">Tentang</a></Button>
          <Button asChild variant="ghost" className="px-4 sm:px-5"><Link href="/login">Masuk</Link></Button>
        </nav>
      </header>
      <main>
        <section className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-4 pt-8 pb-20 sm:px-6 lg:grid-cols-[1fr_1.15fr] lg:pt-16">
          <div>
            <h1 className="text-4xl leading-[1.08] font-semibold sm:text-6xl">Geser batasnya, lihat siapa yang diundang.</h1>
            <p className="mt-6 max-w-[34rem] text-xl leading-relaxed text-muted">HirePulse menilai CV dan menjalankan wawancara teknis tertulis. Tim HR tinggal membaca hasilnya dan memutuskan.</p>
            <div className="mt-8 flex flex-wrap gap-3"><DemoButton size="lg" /><Button asChild variant="outline" size="lg"><Link href={`/jobs/${DEMO_SLUG}`}>Lihat sebagai pelamar</Link></Button></div>
          </div>
          <div className="self-end"><ThresholdDemo points={demoCandidates.map((c) => ({ id: c.name, name: c.name, score: c.score }))} /></div>
        </section>

        <section className="bg-mist">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="max-w-2xl text-3xl font-semibold sm:text-4xl">Dari PDF sampai keputusan</h2>
            <ol className="mt-10 grid gap-x-16 gap-y-10 md:grid-cols-2">
              {steps.map(([title, text], i) => <li key={title} className="grid grid-cols-[2.5rem_1fr]"><span className="text-3xl font-semibold text-brand">{i + 1}</span><div><h3 className="text-xl font-semibold">{title}</h3><p className="mt-1 text-lg leading-relaxed text-muted">{text}</p></div></li>)}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-x-16 gap-y-8 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="text-3xl font-semibold sm:text-4xl">Baca jawabannya, bukan hanya angkanya</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">Setiap jawaban tersimpan lengkap dengan waktu pengerjaannya. Ini contoh dari kandidat fiktif di ruang demo.</p>
          </div>
          <figure className="border-l-4 border-brand pl-6">
            <p className="text-xl font-semibold">{demoQuestions.be[3]}</p>
            <blockquote className="mt-4 text-lg leading-relaxed">{answer}</blockquote>
            <figcaption className="mt-4 text-muted">{sample.name}, dijawab dalam {seconds} detik</figcaption>
          </figure>
        </section>

        <section id="tentang" className="scroll-mt-6 bg-mist">
          <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-8 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="text-lg text-muted">Tentang pembuat</h2>
              <p className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">ANDI BACHDAR DD</p>
              <p className="mt-2 text-lg text-muted">Back end developer, Yogyakarta</p>
            </div>
            <div className="space-y-4 text-lg leading-relaxed">
              <p>Saya mahasiswa Magister Teknologi Informasi di Universitas Gadjah Mada. Sebelumnya saya membangun API dan basis data sebagai back end developer freelance di PT Stechoq Robotika Indonesia.</p>
              <p>HirePulse adalah proyek portofolio saya. Fokusnya ada pada pemisahan data antar perusahaan, pekerjaan latar belakang yang aman diulang, dan AI yang hasilnya selalu bisa diperiksa manusia.</p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Button asChild><a href="https://www.linkedin.com/in/andi-bachdar-dd-62084a380" target="_blank" rel="me noopener noreferrer">Profil LinkedIn</a></Button>
                <Button asChild variant="outline"><a href="https://github.com/ANDI-BACHDAR-DD" target="_blank" rel="me noopener noreferrer">Profil GitHub</a></Button>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer>
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-4 py-8 text-muted sm:px-6">
          <p>Proyek portofolio oleh Andi Bachdar DD</p>
          <a href="https://github.com/ANDI-BACHDAR-DD/hirepulse-ai" className="underline underline-offset-4">Kode sumber</a>
        </div>
      </footer>
    </>
  );
}
