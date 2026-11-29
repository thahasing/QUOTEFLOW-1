"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type Command = {
  id: string;
  label: string;
  hint?: string;
  group: string;
  keywords?: string;
  run: () => void;
};

/** ⌘K palette: type to filter, arrows to move, Enter to run, Esc to close. */
export default function CommandMenu({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return commands;
    return commands
      .map((c) => {
        const hay = `${c.label} ${c.keywords ?? ""} ${c.group}`.toLowerCase();
        const idx = hay.indexOf(s);
        const words = s.split(/\s+/).every((w) => hay.includes(w));
        return { c, score: idx === 0 ? 0 : idx > 0 ? 1 : words ? 2 : 9 };
      })
      .filter((r) => r.score < 9)
      .sort((a, b) => a.score - b.score)
      .map((r) => r.c);
  }, [q, commands]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  const run = (c?: Command) => {
    if (!c) return;
    onClose();
    c.run();
  };

  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-graphite-900/30 px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command menu"
        className="paper w-full max-w-xl animate-toast-in overflow-hidden rounded-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-graphite-400" aria-hidden>
            <circle cx="7" cy="7" r="4.75" />
            <path d="M10.5 10.5l3 3" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                run(results[active]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Search proposals, clients or actions"
            aria-label="Search commands"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-graphite-400"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[11px] font-semibold text-graphite-500">Esc</kbd>
        </div>
        <ul ref={listRef} className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-graphite-500">Nothing matches “{q}”.</li>}
          {results.map((c, i) => {
            const header = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <li key={c.id}>
                {header && <p className="px-3 pb-1 pt-3 text-xs font-semibold text-graphite-400">{header}</p>}
                <button
                  data-i={i}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => run(c)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${
                    i === active ? "bg-ink-50 text-ink-800" : "text-graphite-700"
                  }`}
                >
                  <span className="truncate font-medium">{c.label}</span>
                  {c.hint && <span className="tnum shrink-0 text-xs text-graphite-500">{c.hint}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-graphite-500">
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> to move</span>
          <span><Kbd>Enter</Kbd> to open</span>
          <span className="ml-auto"><Kbd>⌘</Kbd> <Kbd>K</Kbd> anywhere</span>
        </div>
      </div>
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[1.25rem] items-center justify-center rounded border border-line bg-white px-1 py-px font-sans text-[11px] font-semibold text-graphite-500">
      {children}
    </kbd>
  );
}
