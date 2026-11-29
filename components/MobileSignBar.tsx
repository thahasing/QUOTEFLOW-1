"use client";

import { useEffect, useState } from "react";

/** Mobile-only bar that keeps the total and the next step in reach while reading. */
export default function MobileSignBar({ total }: { total: string }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const target = document.getElementById("sign");
    if (!target) return;
    const io = new IntersectionObserver(([e]) => setHidden(e.isIntersecting), { rootMargin: "0px 0px -20% 0px" });
    io.observe(target);
    return () => io.disconnect();
  }, []);
  return (
    <div
      style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))", paddingLeft: "max(1rem, env(safe-area-inset-left))", paddingRight: "max(1rem, env(safe-area-inset-right))" }}
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pt-3 backdrop-blur transition-transform sm:hidden print:hidden ${
        hidden ? "translate-y-full" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-graphite-500">Total</p>
          <p className="tnum text-lg font-bold">{total}</p>
        </div>
        <a href="#sign" className="rounded-xl bg-ink-600 px-5 py-3.5 text-sm font-bold text-white">
          Review and sign
        </a>
      </div>
    </div>
  );
}
