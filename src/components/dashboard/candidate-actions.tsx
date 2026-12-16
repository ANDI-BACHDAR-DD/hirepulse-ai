"use client";

import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createInterviewLink, rejectCandidate, reopenCandidate, retryProcessing, setShortlisted } from "@/app/dashboard/actions";
import { api } from "@/lib/api-client";
import type { ApplicationStatus } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/utils";
import { Button } from "../ui/button";
import { Confirm } from "../ui/confirm";
import { FormMessage, Input } from "../ui/field";

type Props = { id: string; status: ApplicationStatus; shortlisted: boolean; started: boolean; canRetry: boolean };

export function CandidateActions({ id, status, shortlisted, started, canRetry }: Props) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [invite, setInvite] = useState<{ link: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const act = <T,>(work: () => Promise<{ ok: true; data: T } | { ok: false; message: string }>, done?: (data: T) => void) =>
    start(async () => {
      const result = await work();
      setError(result.ok ? "" : result.message);
      if (result.ok) done?.(result.data);
    });
  const canInvite = !started && (status === "NEEDS_REVIEW" || status === "INTERVIEW_INVITED");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {canInvite && <Button disabled={pending} onClick={() => act(() => createInterviewLink(id), (data) => { setInvite(data); setCopied(false); })}>{status === "INTERVIEW_INVITED" ? "Buat tautan wawancara baru" : "Undang wawancara"}</Button>}
        {canRetry && <Button variant="outline" disabled={pending} onClick={() => act(() => retryProcessing(id))}>Nilai ulang</Button>}
        {status !== "REJECTED" && <Button variant="outline" disabled={pending} aria-pressed={shortlisted} onClick={() => act(() => setShortlisted(id, !shortlisted))}><Star className={shortlisted ? "fill-brand text-brand" : ""} aria-hidden />{shortlisted ? "Hapus dari pilihan" : "Tandai pilihan"}</Button>}
        {status === "REJECTED" ? <Button variant="outline" disabled={pending} onClick={() => act(() => reopenCandidate(id))}>Batalkan penolakan</Button>
          : status !== "IN_PROGRESS" && status !== "SCREENING" && <Confirm trigger={<Button variant="ghost" disabled={pending}>Tolak</Button>} title="Tolak kandidat ini?" description="Tautan wawancara yang belum dibuka langsung mati. Kamu masih bisa membatalkan penolakan nanti." action="Tolak" onConfirm={() => act(() => rejectCandidate(id))} />}
      </div>
      <FormMessage>{error}</FormMessage>
      {invite && (
        <div className="max-w-2xl space-y-2 rounded-xl bg-mist p-4" role="status">
          <label htmlFor="invite-link" className="font-medium">Tautan wawancara, berlaku sampai {formatDateTime(invite.expiresAt)}</label>
          <div className="flex gap-2">
            <Input id="invite-link" readOnly value={invite.link} onFocus={(e) => e.currentTarget.select()} />
            <Button variant="outline" onClick={() => navigator.clipboard.writeText(invite.link).then(() => setCopied(true), () => setError("Browser menolak menyalin. Pilih teksnya lalu salin manual."))}>{copied ? "Tersalin" : "Salin"}</Button>
            <Button asChild><a href={invite.link} target="_blank" rel="noreferrer">Buka</a></Button>
          </div>
          <p className="text-sm text-muted">Tautan ini hanya ditampilkan sekali. Tautan sebelumnya sudah tidak berlaku.</p>
        </div>
      )}
    </div>
  );
}

/** Polls while work is running in the background, then refreshes the page once something changed. */
export function LiveStatus({ id, status, finalScore }: { id: string; status: ApplicationStatus; finalScore: number | null }) {
  const router = useRouter();
  const { data, dataUpdatedAt } = useQuery({
    queryKey: ["candidate-status", id, status],
    queryFn: () => api<{ status: ApplicationStatus; finalScore: number | null; stalled: boolean }>(`/api/candidates/${id}/status`),
    refetchInterval: (query) => (query.state.dataUpdateCount > 60 ? false : 3000),
  });
  const changed = data !== undefined && (data.status !== status || data.finalScore !== finalScore || data.stalled);
  useEffect(() => { if (changed) router.refresh(); }, [changed, router, dataUpdatedAt]);
  return <p className="flex items-center gap-2 text-muted" role="status"><LoaderCircle className="size-4 animate-spin" aria-hidden />{status === "SCREENING" ? "CV sedang dinilai. Halaman ini memperbarui diri." : "Jawaban wawancara sedang dinilai. Halaman ini memperbarui diri."}</p>;
}
