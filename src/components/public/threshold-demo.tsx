"use client";

import { useState } from "react";
import { ScoreStrip, type ScorePoint } from "../score-strip";

/** The product's central idea, playable on the first screen. */
export function ThresholdDemo({ points }: { points: ScorePoint[] }) {
  const [threshold, setThreshold] = useState(75);
  const invited = points.filter((p) => p.score >= threshold).length;
  return (
    <div>
      <p className="mb-8 text-2xl" aria-live="polite"><strong>{invited} diundang wawancara</strong>, {points.length - invited} menunggu ditinjau HR</p>
      <ScoreStrip points={points} threshold={threshold} large />
      <label className="mt-5 block">
        <span className="font-medium">Batas skor: {threshold}</span>
        <input type="range" min={0} max={100} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="mt-2 block h-8 w-full accent-brand" />
      </label>
    </div>
  );
}
