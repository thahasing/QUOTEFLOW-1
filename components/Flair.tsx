"use client";

import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";

/* ------------------------------------------------------------------ */
/* Count-up numbers: animate from the previous value to the new one.   */
/* ------------------------------------------------------------------ */

export function useCountUp(value: number, ms = 700) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(start + (value - start) * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, ms]);
  return shown;
}

export function Money({ value, className = "" }: { value: number; className?: string }) {
  const v = useCountUp(value);
  return <span className={`tnum ${className}`}>{formatMoney(Math.round(v), "INR")}</span>;
}

/* ------------------------------------------------------------------ */
/* Client monogram: stable colour per client name.                     */
/* ------------------------------------------------------------------ */

const TINTS: [string, string][] = [
  ["#e7ecfa", "#1f3a93"],
  ["#e3f3ec", "#0c5f46"],
  ["#f8eedc", "#8a4f08"],
  ["#efecfa", "#4a3d9c"],
  ["#fbe9ec", "#97283f"],
  ["#e4f1f5", "#1c5d72"],
];

export function Monogram({ name, size = 36 }: { name: string; size?: number }) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/);
  const initials = ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = TINTS[h % TINTS.length];
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-[10px] font-bold tracking-tight"
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Pipeline bar: where the money is, re-flowing live.                  */
/* ------------------------------------------------------------------ */

export function PipelineBar({
  signed,
  awaiting,
  changes,
  counts,
  winRate,
}: {
  signed: number;
  awaiting: number;
  changes: number;
  counts: { signed: number; awaiting: number; changes: number };
  winRate: number;
}) {
  const total = signed + awaiting + changes || 1;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const seg = [
    { key: "signed", label: "Signed", value: signed, n: counts.signed, bar: "bg-stamp-600", text: "text-stamp-700" },
    { key: "awaiting", label: "Awaiting signature", value: awaiting, n: counts.awaiting, bar: "bg-ink-500", text: "text-ink-700" },
    { key: "changes", label: "Changes requested", value: changes, n: counts.changes, bar: "bg-ochre-600", text: "text-ochre-700" },
  ];
  const win = useCountUp(winRate);
  return (
    <div className="paper mt-5 rounded-2xl p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="text-sm text-graphite-500">Total pipeline</p>
          <Money value={signed + awaiting + changes} className="text-3xl font-bold tracking-[-0.03em] text-graphite-900" />
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {seg.map((s) => (
            <div key={s.key}>
              <dt className="flex items-center gap-1.5 text-xs font-medium text-graphite-500">
                <span className={`h-2 w-2 rounded-full ${s.bar}`} aria-hidden />
                {s.label}
                <span className="tnum text-graphite-400">{s.n}</span>
              </dt>
              <dd>
                <Money value={s.value} className={`text-lg font-bold ${s.text}`} />
              </dd>
            </div>
          ))}
          <div>
            <dt className="text-xs font-medium text-graphite-500">Win rate</dt>
            <dd className="tnum text-lg font-bold text-graphite-900">{Math.round(win)}%</dd>
          </div>
        </dl>
      </div>
      <div className="mt-4 flex h-2.5 gap-1 overflow-hidden rounded-full bg-desk" role="img" aria-label={`Signed ${Math.round((signed / total) * 100)}%, awaiting ${Math.round((awaiting / total) * 100)}%, changes ${Math.round((changes / total) * 100)}%`}>
        {seg.map((s) => (
          <span
            key={s.key}
            className={`${s.bar} h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)]`}
            style={{ width: ready ? `${(s.value / total) * 100}%` : "0%" }}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tiny animated tick for copy buttons.                                */
/* ------------------------------------------------------------------ */

export function Tick() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" className="animate-pop" aria-hidden>
      <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
