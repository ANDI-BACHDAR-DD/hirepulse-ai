"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import type { InterviewView } from "@/lib/interview/service";
import { cn, formatDateTime } from "@/lib/utils";
import { Button } from "./ui/button";
import { FormMessage, Textarea } from "./ui/field";

const TOTAL = 5;
const SECONDS = 180;
const LARGE_PASTE = 120;
const URL = "/api/interview/chat";

type Active = Extract<InterviewView, { phase: "active" }>;

export function InterviewRoom({ token, initial }: { token: string; initial: InterviewView }) {
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = useCallback(async (body: object) => {
    setBusy(true);
    setError("");
    try {
      setView(await api<InterviewView>(URL, { token, ...body }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Terjadi kesalahan. Coba lagi.");
      throw e;
    } finally {
      setBusy(false);
    }
  }, [token]);

  if (view.phase === "completed") {
    return <section className="py-20"><h1 className="text-4xl font-semibold">Wawancara selesai</h1><p className="mt-4 text-xl leading-relaxed text-muted">Terima kasih. Semua jawabanmu sudah tersimpan dan akan dibaca oleh tim HR. Kamu boleh menutup halaman ini.</p></section>;
  }

  if (view.phase === "ready") {
    return (
      <section className="py-12">
        <h1 className="text-4xl font-semibold">Halo, {view.candidateName}</h1>
        <p className="mt-4 text-xl leading-relaxed">Ini wawancara teknis tertulis untuk posisi <strong>{view.jobTitle}</strong> di {view.organizationName}.</p>
        <ul className="mt-8 list-disc space-y-3 pl-5 text-lg">
          <li>Ada {TOTAL} pertanyaan. Setiap jawaban punya waktu 3 menit.</li>
          <li>Waktu tetap berjalan walaupun halaman ditutup atau dimuat ulang. Tulisanmu tersimpan otomatis.</li>
          <li>Jawaban yang sudah dikirim tidak bisa diubah.</li>
          <li>Kami mencatat saat kamu berpindah tab dan menempel teks panjang. HR melihat catatan ini sebagai bahan pertimbangan.</li>
          <li>Pertanyaan disusun dan jawaban dinilai dengan bantuan AI. Keputusan akhir dibuat oleh HR.</li>
        </ul>
        <div className="mt-8 space-y-4">
          <FormMessage>{error}</FormMessage>
          <Button size="lg" disabled={busy} onClick={() => send({ action: "start" }).catch(() => {})}>{busy ? "Menyiapkan pertanyaan pertama" : "Mulai wawancara"}</Button>
          <p className="text-muted">Siapkan sekitar 15 menit tanpa gangguan. Tautan berlaku sampai {formatDateTime(view.expiresAt)}.</p>
        </div>
      </section>
    );
  }

  return <Question key={view.number} token={token} view={view} busy={busy} error={error} onSubmit={(answer) => send({ action: "answer", question: view.number, answer })} />;
}

function Question({ token, view, busy, error, onSubmit }: { token: string; view: Active; busy: boolean; error: string; onSubmit: (answer: string) => Promise<void> }) {
  const [answer, setAnswer] = useState(view.draft);
  const [left, setLeft] = useState(view.secondsLeft);
  const latest = useRef(view.draft);
  const saved = useRef(view.draft);
  const submitting = useRef(false);

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    await onSubmit(latest.current).catch(() => {});
    submitting.current = false;
  }, [onSubmit]);
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; }, [submit]);

  const progress = useCallback((events: { type: string; characters?: number }[]) => {
    const draft = latest.current;
    // keepalive lets the request finish even when the tab is closing.
    return api(URL, { action: "progress", token, question: view.number, draft, events }, { keepalive: true }).then(() => { saved.current = draft; }, () => {});
  }, [token, view.number]);

  useEffect(() => {
    // performance.now() cannot be changed by the visitor's clock. The server checks the time again anyway.
    const deadline = performance.now() + view.secondsLeft * 1000;
    let fired = false;
    const tick = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0 && !fired) { fired = true; void submitRef.current(); }
    }, 250);
    const autosave = setInterval(() => { if (latest.current !== saved.current && !submitting.current) void progress([]); }, 5000);
    const hidden = () => { if (document.hidden) void progress([{ type: "tab_hidden" }]); };
    document.addEventListener("visibilitychange", hidden);
    return () => { clearInterval(tick); clearInterval(autosave); document.removeEventListener("visibilitychange", hidden); };
  }, [view.secondsLeft, progress]);

  const urgent = left <= 30;
  return (
    <section className="py-8">
      <div className="flex items-center justify-between gap-6">
        <p className="text-lg text-muted">Pertanyaan {view.number} dari {TOTAL}</p>
        <p role="timer" aria-label={`Sisa waktu ${left} detik`} className={cn("text-3xl font-semibold", urgent && "text-brand")}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-mist" aria-hidden><div className={cn("h-full rounded-full transition-[width] duration-300 ease-linear", urgent ? "bg-brand" : "bg-pass")} style={{ width: `${(left / SECONDS) * 100}%` }} /></div>
      <p className="sr-only" aria-live="polite">{left === 60 ? "Sisa satu menit" : left === 15 ? "Sisa 15 detik" : ""}</p>

      <form className="mt-8 space-y-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <h1 id="question" className="text-2xl leading-snug font-semibold sm:text-3xl">{view.question}</h1>
        <Textarea
          aria-labelledby="question" autoFocus rows={11} maxLength={5000} value={answer} readOnly={busy || left === 0} placeholder="Tulis jawabanmu di sini" className="text-lg"
          onChange={(e) => { setAnswer(e.target.value); latest.current = e.target.value; }}
          onPaste={(e) => { const { length } = e.clipboardData.getData("text"); if (length >= LARGE_PASTE) void progress([{ type: "large_paste", characters: length }]); }}
        />
        <FormMessage>{error}</FormMessage>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-muted">{answer.length} dari 5000 karakter</p>
          <Button type="submit" disabled={busy}>{busy ? (view.number === TOTAL ? "Menyimpan jawaban" : "Menyiapkan pertanyaan berikutnya") : view.number === TOTAL ? "Kirim dan selesaikan" : "Kirim jawaban"}</Button>
        </div>
      </form>
    </section>
  );
}
