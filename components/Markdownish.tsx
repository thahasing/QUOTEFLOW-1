/** Tiny, dependency-free renderer for bullet lists, headings and paragraphs. */
export function Markdownish({ text, className = "" }: { text: string; className?: string }) {
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={blocks.length} className="my-2 space-y-2">
          {list.map((item, i) => (
            <li key={i} className="flex gap-3">
              <svg width="16" height="16" viewBox="0 0 16 16" className="mt-[5px] shrink-0 text-ink-500" aria-hidden>
                <path d="M3.5 8.3l2.8 2.7 6.2-6.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{inline(item)}</span>
            </li>
          ))}
        </ul>
      );
      list = [];
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      list.push(bullet[1]);
      continue;
    }
    flush();
    if (!line) continue;
    const h = line.match(/^#{1,6}\s+(.*)$/);
    blocks.push(
      h ? (
        <p key={blocks.length} className="mt-4 font-semibold text-graphite-900">
          {inline(h[1])}
        </p>
      ) : (
        <p key={blocks.length} className="my-2">
          {inline(line)}
        </p>
      )
    );
  }
  flush();
  return <div className={className}>{blocks}</div>;
}

function inline(s: string): React.ReactNode {
  return s.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-semibold text-graphite-900">
        {p.slice(2, -2)}
      </strong>
    ) : (
      p
    )
  );
}
