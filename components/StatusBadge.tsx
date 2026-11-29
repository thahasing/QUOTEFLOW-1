import type { Status } from "@/lib/proposals";

const map: Record<Status, { cls: string; label: string; short: string }> = {
  Pending: { cls: "bg-ink-50 text-ink-700 ring-ink-200", label: "Awaiting signature", short: "Awaiting" },
  "Changes Requested": { cls: "bg-ochre-50 text-ochre-700 ring-ochre-100", label: "Changes requested", short: "Changes" },
  Approved: { cls: "bg-stamp-50 text-stamp-700 ring-stamp-100", label: "Signed", short: "Signed" },
};

export function StatusBadge({ status, short }: { status: Status; short?: boolean }) {
  const s = map[status];
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${s.cls}`}>
      {short ? s.short : s.label}
    </span>
  );
}
