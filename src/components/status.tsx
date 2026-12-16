import type { ApplicationStatus } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

export const statusLabels: Record<Exclude<ApplicationStatus, "DRAFT">, string> = {
  SCREENING: "CV sedang dinilai",
  NEEDS_REVIEW: "Perlu ditinjau",
  INTERVIEW_INVITED: "Diundang",
  IN_PROGRESS: "Sedang wawancara",
  COMPLETED: "Wawancara selesai",
  REJECTED: "Ditolak",
};
const tones: Record<string, string> = {
  NEEDS_REVIEW: "bg-warn-soft text-warn",
  INTERVIEW_INVITED: "bg-pass-soft text-pass",
  IN_PROGRESS: "bg-pass-soft text-pass",
  COMPLETED: "bg-ink text-white",
};
export const StatusBadge = ({ status }: { status: ApplicationStatus }) => (
  <span className={cn("inline-block rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap", tones[status] ?? "bg-mist text-muted")}>
    {status === "DRAFT" ? "Draf" : statusLabels[status]}
  </span>
);

export const verdictLabels = { STRONG_HIRE: "Sangat disarankan", HIRE: "Disarankan", NO_HIRE: "Belum disarankan" } as const;
export const engineLabel = (engine: string) =>
  engine === "keyword-rules" ? "Dihitung dari kata kunci, bukan AI" : engine === "demo" ? "Data contoh" : `Dinilai oleh ${engine}`;
