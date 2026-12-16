import { Star } from "lucide-react";
import Link from "next/link";
import type { listCandidates } from "@/lib/queries";
import { cn, formatDate } from "@/lib/utils";
import { StatusBadge } from "../status";

type Row = Awaited<ReturnType<typeof listCandidates>>[number];

const Score = ({ value, pass }: { value: number | null; pass?: boolean }) =>
  value === null ? <span className="text-muted" aria-label="belum ada">–</span> : <span className={cn("font-semibold", pass && "text-pass")}>{value}</span>;

export function CandidateTable({ rows }: { rows: Row[] }) {
  if (!rows.length) return <p className="rounded-xl bg-mist p-6 text-muted">Tidak ada kandidat yang cocok. Ubah saringannya, atau bagikan tautan lowonganmu supaya lamaran masuk.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[46rem] text-left">
        <thead className="border-b text-sm text-muted">
          <tr><th className="py-2 pr-4 font-medium">Kandidat</th><th className="py-2 pr-4 font-medium">Lowongan</th><th className="py-2 pr-4 text-right font-medium">Skor CV</th><th className="py-2 pr-6 text-right font-medium">Wawancara</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 font-medium">Masuk</th></tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="relative border-b hover:bg-mist">
              <td className="py-3 pr-4">
                <Link href={`/dashboard/candidates/${c.id}`} className="font-semibold after:absolute after:inset-0">{c.name}</Link>
                {c.shortlisted && <Star className="ml-1.5 inline size-4 fill-brand text-brand" aria-label="Kandidat pilihan" />}
                <span className="block text-sm text-muted">{c.email}</span>
              </td>
              <td className="py-3 pr-4">{c.jobTitle}</td>
              <td className="py-3 pr-4 text-right"><Score value={c.cvScore} pass={c.cvScore !== null && c.cvScore >= c.passingScore} /></td>
              <td className="py-3 pr-6 text-right"><Score value={c.finalScore} /></td>
              <td className="py-3 pr-4"><StatusBadge status={c.status} /></td>
              <td className="py-3 whitespace-nowrap text-muted">{formatDate(c.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
