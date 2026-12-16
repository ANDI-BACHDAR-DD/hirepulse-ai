import Link from "next/link";
import { cn } from "@/lib/utils";

export type ScorePoint = { id: string; name: string; score: number; href?: string };

/** Stacks people whose scores are closer than `gap` points, so no mark hides another. */
export function stackPoints(points: ScorePoint[], gap: number): (ScorePoint & { level: number })[] {
  const lastAtLevel: number[] = [];
  return [...points].sort((a, b) => a.score - b.score).map((point) => {
    let level = lastAtLevel.findIndex((score) => point.score - score >= gap);
    if (level === -1) level = lastAtLevel.length;
    lastAtLevel[level] = point.score;
    return { ...point, level };
  });
}

/** Every applicant as one mark on a 0 to 100 scale, with the passing score as a line through it. */
export function ScoreStrip({ points, threshold, large = false, className }: { points: ScorePoint[]; threshold: number; large?: boolean; className?: string }) {
  const stacked = stackPoints(points, large ? 7 : 4);
  const [step, size] = large ? [30, 22] : [18, 14];
  const height = (Math.max(0, ...stacked.map((p) => p.level)) + 1) * step + 10;
  const passed = points.filter((p) => p.score >= threshold).length;
  return (
    <figure className={className} aria-label={`${passed} dari ${points.length} kandidat mencapai batas ${threshold}`}>
      <div className={cn("relative", large ? "mx-3" : "mx-2")} style={{ height }}>
        <div className="absolute inset-y-0 right-0 bg-pass-soft transition-[left] duration-200" style={{ left: `${threshold}%` }} />
        <div className="absolute inset-y-0 border-l-2 border-ink transition-[left] duration-200" style={{ left: `${threshold}%` }} />
        {stacked.map((p) => {
          const mark = cn("absolute block -translate-x-1/2 rounded-full border-2 transition-colors", p.score >= threshold ? "border-pass bg-pass" : "border-muted bg-paper");
          const style = { left: `${p.score}%`, bottom: p.level * step + 6, width: size, height: size };
          const label = `${p.name}, skor ${p.score}`;
          return p.href ? <Link key={p.id} href={p.href} title={label} aria-label={label} className={cn(mark, "hover:ring-4 hover:ring-brand/25")} style={style} /> : <span key={p.id} title={label} className={mark} style={style} />;
        })}
      </div>
      <div className={cn("relative border-t-2 border-ink text-sm text-muted", large ? "mx-3 h-7" : "mx-2 h-6")} aria-hidden>
        {[0, 25, 50, 75, 100].map((n) => <span key={n} className="absolute top-1 -translate-x-1/2" style={{ left: `${n}%` }}>{n}</span>)}
      </div>
    </figure>
  );
}
