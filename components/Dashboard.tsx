"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import type { Activity, Feedback, LineItem, ProposalWithStats } from "@/lib/proposals";
import { computeTotals, CURRENCIES, formatMoney } from "@/lib/money";
import { fmtDateTime, timeAgo } from "@/lib/time";
import { deleteProposalAction, saveProposalAction, signOutAction } from "@/app/actions";
import { StatusBadge } from "./StatusBadge";
import { Wordmark } from "./Logo";
import CommandMenu, { Kbd, type Command } from "./CommandMenu";
import { Monogram, PipelineBar, Tick } from "./Flair";

type FeedbackRow = Feedback & { slug: string; title: string; client_name: string };
type View = "proposals" | "feedback" | "connect";

type Props = {
  workspaceName: string;
  isDemo: boolean;
  mcpUrl: string;
  dashboardLink: string;
  baseUrl: string;
  proposals: ProposalWithStats[];
  feedback: FeedbackRow[];
  activity: Activity[];
  initialSlug: string | null;
  welcome: boolean;
};

type Draft = {
  client_name: string;
  title: string;
  overview: string;
  deliverables: string;
  timeline: string;
  payment_terms: string;
  currency: string;
  tax_rate: number;
  line_items: LineItem[];
};

type Toast = {
  id: string;
  tone: "ink" | "stamp" | "ochre" | "plain";
  title: string;
  body: string;
  slug?: string;
  action?: { label: string; run: () => void };
};

/** Animate a UI state change with the View Transitions API when available. */
function withTransition(update: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!d.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return update();
  d.startViewTransition(() => flushSync(update));
}

const toDraft = (p: ProposalWithStats): Draft => ({
  client_name: p.client_name,
  title: p.title,
  overview: p.overview,
  deliverables: p.deliverables,
  timeline: p.timeline,
  payment_terms: p.payment_terms,
  currency: p.currency,
  tax_rate: p.tax_rate,
  line_items: p.line_items.map((i) => ({ ...i })),
});
const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);
const totalOf = (p: ProposalWithStats) => computeTotals(p.line_items, p.tax_rate).total;

/* =====================================================================
   Dashboard
   ===================================================================== */

export default function Dashboard(props: Props) {
  const { proposals, feedback, activity, isDemo, mcpUrl, baseUrl } = props;
  const router = useRouter();

  const [view, setView] = useState<View>(props.welcome || proposals.length === 0 ? "connect" : "proposals");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(props.initialSlug ?? proposals[0]?.slug ?? null);
  const selected = proposals.find((p) => p.slug === selectedSlug) ?? null;

  const [draft, setDraft] = useState<Draft | null>(selected ? toDraft(selected) : null);
  const [base, setBase] = useState<Draft | null>(selected ? toDraft(selected) : null);
  const [loadedKey, setLoadedKey] = useState<string | null>(selected ? `${selected.slug}:${selected.updated_at}` : null);
  const [tab, setTab] = useState<"proposal" | "activity">("proposal");
  const [filter, setFilter] = useState<"All" | "Pending" | "Changes Requested" | "Approved">("All");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [flash, setFlash] = useState<Record<string, number>>({});
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const [cmdOpen, setCmdOpen] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const deleteTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const listPainted = useRef(false);
  useEffect(() => {
    const id = setTimeout(() => (listPainted.current = true), 900);
    return () => clearTimeout(id);
  }, []);

  const dirty = !!(draft && base && !same(base, draft));
  const locked = selected?.status === "Approved";

  /* ---------- live sync ---------- */

  useEffect(() => {
    const id = setInterval(() => {
      router.refresh();
      setNow(Date.now());
    }, 4000);
    return () => clearInterval(id);
  }, [router]);

  useEffect(() => {
    if (!selectedSlug && proposals[0]) setSelectedSlug(proposals[0].slug);
  }, [proposals, selectedSlug]);

  // Pull server changes into the editor unless the user has unsaved edits.
  useEffect(() => {
    if (!selected) {
      setDraft(null);
      setBase(null);
      setLoadedKey(null);
      return;
    }
    const key = `${selected.slug}:${selected.updated_at}`;
    const switched = !loadedKey?.startsWith(selected.slug + ":");
    if (key !== loadedKey && (switched || !dirty || selected.status === "Approved")) {
      setDraft(toDraft(selected));
      setBase(toDraft(selected));
      setLoadedKey(key);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.slug, selected?.updated_at]);

  // First proposal arrives while on the connect screen: jump to it.
  const prevCount = useRef(proposals.length);
  useEffect(() => {
    if (prevCount.current === 0 && proposals.length > 0) {
      setView("proposals");
      setSelectedSlug(proposals[0].slug);
    }
    prevCount.current = proposals.length;
  }, [proposals]);

  // Live alerts: diff activity between refreshes.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(activity.map((a) => a.id));
      return;
    }
    const fresh = activity.filter((a) => !seen.current!.has(a.id));
    fresh.forEach((a) => seen.current!.add(a.id));
    const incoming = fresh.filter((a) => a.actor !== "You").reverse();
    if (!incoming.length) return;
    const next: Toast[] = [];
    const flashes: Record<string, number> = {};
    for (const a of incoming) {
      const p = proposals.find((x) => x.id === a.proposal_id);
      if (!p) continue;
      flashes[p.slug] = Date.now();
      const t = toastFor(a, p);
      if (t) next.push(t);
    }
    if (next.length) {
      setToasts((ts) => [...ts, ...next].slice(-4));
      next.forEach((t) => setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== t.id)), 6500));
    }
    setFlash((f) => ({ ...f, ...flashes }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity]);

  // Warn before closing with unsaved changes.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  /* ---------- derived ---------- */

  const stats = useMemo(() => {
    const inr = proposals.filter((p) => p.currency === "INR");
    const signed = inr.filter((p) => p.status === "Approved");
    return {
      pipeline: inr.filter((p) => p.status !== "Approved").reduce((s, p) => s + totalOf(p), 0),
      signed: signed.reduce((s, p) => s + totalOf(p), 0),
      awaitingValue: inr.filter((p) => p.status === "Pending").reduce((s, p) => s + totalOf(p), 0),
      changesValue: inr.filter((p) => p.status === "Changes Requested").reduce((s, p) => s + totalOf(p), 0),
      winRate: proposals.length ? Math.round((proposals.filter((p) => p.status === "Approved").length / proposals.length) * 100) : 0,
      counts: {
        All: proposals.length,
        Pending: proposals.filter((p) => p.status === "Pending").length,
        "Changes Requested": proposals.filter((p) => p.status === "Changes Requested").length,
        Approved: proposals.filter((p) => p.status === "Approved").length,
      },
    };
  }, [proposals]);

  const openFeedbackAll = feedback.filter((f) => !f.resolved);
  const feed = useMemo(() => {
    const byId = new Map(proposals.map((p) => [p.id, p]));
    return activity
      .filter((a) => byId.has(a.proposal_id))
      .slice(0, 6)
      .map((a) => {
        const p = byId.get(a.proposal_id)!;
        const text =
          a.type === "created"
            ? `Claude drafted ${p.client_name}`
            : a.type === "edited"
              ? `${a.actor === "Claude" ? "Claude revised" : "You edited"} ${p.client_name}`
              : a.type === "viewed"
                ? `${p.client_name} opened the proposal`
                : a.type === "changes_requested"
                  ? `${a.actor} asked for changes`
                  : `${a.actor} signed ${p.client_name}`;
        return { id: a.id, slug: p.slug, text, at: a.created_at, type: a.type };
      });
  }, [activity, proposals]);
  const shown = proposals.filter((p) => !hidden.has(p.slug));
  const visible = filter === "All" ? shown : shown.filter((p) => p.status === filter);
  const selFeedback = feedback.filter((f) => selected && f.proposal_id === selected.id);
  const openFeedback = selFeedback.filter((f) => !f.resolved);
  const selActivity = activity.filter((a) => selected && a.proposal_id === selected.id);

  /* ---------- actions ---------- */

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(label);
    setTimeout(() => setCopied((c) => (c === label ? null : c)), 1800);
  };

  const pushToast = useCallback((t: Omit<Toast, "id">, ms = 4500) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((ts) => [...ts, { ...t, id }].slice(-4));
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), ms);
    return id;
  }, []);
  const dismissToast = (id: string) => setToasts((ts) => ts.filter((x) => x.id !== id));

  const goView = (v: View) => withTransition(() => setView(v));

  const select = (p: ProposalWithStats, d?: Draft) => {
    setSelectedSlug(p.slug);
    setDraft(d ?? toDraft(p));
    setBase(toDraft(p));
    setLoadedKey(`${p.slug}:${p.updated_at}`);
    setError(null);
    setTab("proposal");
    window.history.replaceState(null, "", `/dashboard?p=${p.slug}`);
  };

  const open = (slug: string) => {
    const p = proposals.find((x) => x.slug === slug);
    if (!p) return;
    if (slug === selectedSlug) return goView("proposals");
    // No "are you sure?": switch right away, and offer to bring unsaved edits back.
    const prev = dirty && selected && draft ? { p: selected, d: draft } : null;
    withTransition(() => {
      setView("proposals");
      select(p);
    });
    if (prev) {
      const id = pushToast(
        {
          tone: "plain",
          title: "Unsaved edits set aside",
          body: `Your changes to ${prev.p.title} weren't saved.`,
          action: { label: "Restore", run: () => { dismissToast(id); withTransition(() => select(prev.p, prev.d)); } },
        },
        8000
      );
    }
  };

  const save = () => {
    if (!selected || !draft || !base) return;
    setError(null);
    const patch: Partial<Draft> = {};
    for (const k of Object.keys(draft) as (keyof Draft)[])
      if (JSON.stringify(draft[k]) !== JSON.stringify(base[k])) (patch as Record<string, unknown>)[k] = draft[k];
    const wasChanges = selected.status === "Changes Requested";
    const prevBase = base;
    // Optimistic: treat it as saved immediately, roll back if the server says no.
    setBase(draft);
    pushToast({
      tone: wasChanges ? "ink" : "plain",
      title: wasChanges ? "Revision sent" : "Changes saved",
      body: wasChanges ? `${selected.client_name} can now review and sign the new version.` : "The client link shows the new version.",
    });
    startTransition(async () => {
      const res = await saveProposalAction(selected.slug, patch);
      if (res.ok) {
        setLoadedKey(null);
        router.refresh();
      } else {
        setBase(prevBase);
        setError(res.error);
        pushToast({ tone: "ochre", title: "Couldn't save", body: res.error }, 7000);
      }
    });
  };

  const remove = () => {
    if (!selected) return;
    const victim = selected;
    const next = shown.find((p) => p.slug !== victim.slug);
    // Hide now, delete for real after the undo window closes.
    withTransition(() => {
      setHidden((h) => new Set(h).add(victim.slug));
      if (next) select(next);
      else {
        setSelectedSlug(null);
        setDraft(null);
        setBase(null);
        setLoadedKey(null);
      }
    });
    const timer = setTimeout(async () => {
      deleteTimers.current.delete(victim.slug);
      const res = await deleteProposalAction(victim.slug);
      if (!res.ok) {
        setHidden((h) => { const n = new Set(h); n.delete(victim.slug); return n; });
        pushToast({ tone: "ochre", title: "Couldn't delete", body: res.error }, 7000);
      }
      router.refresh();
    }, 6000);
    deleteTimers.current.set(victim.slug, timer);
    const id = pushToast(
      {
        tone: "plain",
        title: "Proposal deleted",
        body: `${victim.client_name}, ${victim.title}`,
        action: {
          label: "Undo",
          run: () => {
            clearTimeout(deleteTimers.current.get(victim.slug));
            deleteTimers.current.delete(victim.slug);
            dismissToast(id);
            withTransition(() => {
              setHidden((h) => { const n = new Set(h); n.delete(victim.slug); return n; });
              select(victim);
            });
          },
        },
      },
      6000
    );
  };

  /* ---------- keyboard ---------- */

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const commands: Command[] = useMemo(() => {
    const list: Command[] = shown.map((p) => ({
      id: "p-" + p.slug,
      group: "Proposals",
      label: `${p.client_name}: ${p.title}`,
      hint: formatMoney(totalOf(p), p.currency),
      keywords: `${p.status} ${p.signed_by ?? ""}`,
      run: () => open(p.slug),
    }));
    list.push(
      { id: "v-proposals", group: "Go to", label: "Proposals", run: () => goView("proposals") },
      { id: "v-feedback", group: "Go to", label: "Client feedback", hint: openFeedbackAll.length ? `${openFeedbackAll.length} open` : undefined, run: () => goView("feedback") },
      { id: "v-connect", group: "Go to", label: "Connect Claude", run: () => goView("connect") },
      { id: "a-mcp", group: "Actions", label: "Copy MCP URL", keywords: "connector claude", run: () => copy(mcpUrl, "mcp") }
    );
    if (selected) {
      list.push(
        { id: "a-link", group: "Actions", label: `Copy client link for ${selected.client_name}`, run: () => copy(`${baseUrl}/p/${selected.slug}`, "client") },
        { id: "a-preview", group: "Actions", label: `Preview ${selected.client_name} as client`, run: () => window.open(`/p/${selected.slug}?preview=1`, "_blank") }
      );
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, selected, openFeedbackAll.length, mcpUrl, baseUrl]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => draft && setDraft({ ...draft, [k]: v });
  const setItem = (i: number, patch: Partial<LineItem>) =>
    draft && setDraft({ ...draft, line_items: draft.line_items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });

  /* ---------- render ---------- */

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <Sidebar
        view={view}
        setView={goView}
        onSearch={() => setCmdOpen(true)}
        feed={feed}
        now={now}
        onOpen={open}
        workspaceName={props.workspaceName}
        isDemo={isDemo}
        counts={{ proposals: shown.length, feedback: openFeedbackAll.length }}
        mcpUrl={mcpUrl}
        copied={copied === "mcp"}
        onCopyMcp={() => copy(mcpUrl, "mcp")}
      />

      <div className="min-w-0 pb-28">
        {view === "connect" && (
          <ConnectView
            mcpUrl={mcpUrl}
            dashboardLink={props.dashboardLink}
            isDemo={isDemo}
            welcome={props.welcome}
            hasProposals={proposals.length > 0}
            copy={copy}
            copied={copied}
            goProposals={() => setView("proposals")}
          />
        )}

        {view === "feedback" && <FeedbackView feedback={feedback} now={now} open={open} copy={copy} copied={copied} />}

        {view === "proposals" && (
          <div className="px-5 py-6 lg:px-8">
            {/* Page header */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-balance text-2xl font-bold tracking-[-0.02em]">Proposals</h1>
                <p className="mt-1 text-sm text-graphite-500">Everything Claude drafted for you, and where each deal stands.</p>
              </div>
              <span className="flex items-center gap-2 text-xs font-medium text-graphite-500" title="Updates every few seconds">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-stamp-600 opacity-40" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-stamp-600" />
                </span>
                Live
              </span>
            </div>

            {proposals.length > 0 && (
              <PipelineBar
                signed={stats.signed}
                awaiting={stats.awaitingValue}
                changes={stats.changesValue}
                counts={{ signed: stats.counts.Approved, awaiting: stats.counts.Pending, changes: stats.counts["Changes Requested"] }}
                winRate={stats.winRate}
              />
            )}

            {proposals.length === 0 ? (
              <EmptyProposals onConnect={() => setView("connect")} />
            ) : (
              <div className="mt-6 grid gap-6 xl:grid-cols-[360px_1fr]">
                {/* List */}
                <section aria-label="Proposal list" className="paper self-start overflow-hidden rounded-xl">
                  <div className="flex gap-1 overflow-x-auto border-b border-line-soft p-2" role="tablist">
                    {(["All", "Pending", "Changes Requested", "Approved"] as const).map((f) => (
                      <button
                        key={f}
                        role="tab"
                        aria-selected={filter === f}
                        onClick={() => setFilter(f)}
                        className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px] font-semibold transition ${
                          filter === f ? "bg-ink-50 text-ink-700" : "text-graphite-500 hover:bg-desk hover:text-graphite-900"
                        }`}
                      >
                        {f === "Pending" ? "Awaiting" : f === "Changes Requested" ? "Changes" : f === "Approved" ? "Signed" : "All"}
                        <span className="tnum text-[11px] font-medium opacity-70">{stats.counts[f]}</span>
                      </button>
                    ))}
                  </div>
                  {visible.length === 0 ? (
                    <p className="px-5 py-10 text-center text-sm text-graphite-500">No proposals in this view.</p>
                  ) : (
                    <ul className="max-h-[calc(100vh-220px)] divide-y divide-line-soft overflow-y-auto">
                      {visible.map((p, i) => (
                        <ListRow
                          index={i}
                          firstPaint={!listPainted.current}
                          key={`${p.slug}-${flash[p.slug] ?? 0}`}
                          p={p}
                          active={p.slug === selectedSlug}
                          now={now}
                          flashKey={flash[p.slug]}
                          onClick={() => open(p.slug)}
                        />
                      ))}
                    </ul>
                  )}
                </section>

                {/* Detail */}
                {selected && draft && base ? (
                  <section aria-label="Proposal" className="min-w-0">
                    <DetailHeader
                      p={selected}
                      clientUrl={`${baseUrl}/p/${selected.slug}`}
                      copied={copied === "client"}
                      onCopy={() => copy(`${baseUrl}/p/${selected.slug}`, "client")}
                      now={now}
                    />
                    <Tracker p={selected} feedback={selFeedback} now={now} />

                    {openFeedback.length > 0 && (
                      <div className="mt-4 rounded-xl border border-ochre-100 bg-ochre-50 p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ochre-700">
                              {openFeedback[0].author} asked for changes {timeAgo(openFeedback[0].created_at, now)}
                            </p>
                            {openFeedback.map((f) => (
                              <p key={f.id} className="mt-1.5 text-[15px] leading-relaxed text-graphite-900">“{f.message}”</p>
                            ))}
                          </div>
                          <button
                            onClick={() => copy(`Check the client feedback on the ${selected.client_name} proposal in SignOff and revise it.`, "ask")}
                            className="shrink-0 rounded-lg border border-ochre-100 bg-white px-3 py-2 text-sm font-semibold text-ochre-700 hover:border-ochre-600"
                          >
                            {copied === "ask" ? "Prompt copied" : "Copy prompt for Claude"}
                          </button>
                        </div>
                        <p className="mt-3 text-xs text-ochre-700">Edit below and save, or paste the prompt into Claude. Either way the client gets the new version at the same link.</p>
                      </div>
                    )}

                    {/* Tabs */}
                    <div className="mt-5 flex gap-5 border-b border-line" role="tablist">
                      {(
                        [
                          ["proposal", "Proposal"],
                          ["activity", `Activity`],
                        ] as const
                      ).map(([k, l]) => (
                        <button
                          key={k}
                          role="tab"
                          aria-selected={tab === k}
                          onClick={() => setTab(k)}
                          className={`-mb-px border-b-2 pb-2.5 text-sm font-semibold transition ${
                            tab === k ? "border-ink-600 text-graphite-900" : "border-transparent text-graphite-500 hover:text-graphite-900"
                          }`}
                        >
                          {l}
                          {k === "activity" && <span className="tnum ml-1.5 text-xs font-medium text-graphite-400">{selActivity.length}</span>}
                        </button>
                      ))}
                    </div>

                    {tab === "proposal" ? (
                      <Editor draft={draft} locked={locked} set={set} setItem={setItem} p={selected} onDelete={isDemo ? undefined : remove} pending={pending} />
                    ) : (
                      <ActivityView activity={selActivity} feedback={selFeedback} now={now} p={selected} />
                    )}
                  </section>
                ) : (
                  <div className="paper flex min-h-[360px] items-center justify-center rounded-xl text-sm text-graphite-500">
                    Pick a proposal from the list.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Save bar: only when there is something to save */}
      {dirty && !locked && view === "proposals" && selected && (
        <div className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-4" role="region" aria-label="Unsaved changes">
          <div className="flex w-full max-w-xl animate-toast-in items-center gap-3 rounded-xl bg-graphite-900 py-2.5 pl-5 pr-2.5 text-white shadow-2xl">
            <p className="min-w-0 flex-1 truncate text-sm">
              {error ? <span className="text-ochre-100">{error}</span> : <>Unsaved changes to <b>{selected.title}</b></>}
            </p>
            <button
              onClick={() => {
                setDraft(base);
                setError(null);
              }}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-white/70 hover:bg-white/10 hover:text-white"
            >
              Discard
            </button>
            <button
              onClick={save}
              disabled={pending}
              className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-graphite-900 hover:bg-ink-50 disabled:opacity-60"
            >
              <span className="flex items-center gap-2">
                {selected.status === "Changes Requested" ? "Send revision" : "Save changes"}
                <span className="hidden gap-0.5 sm:flex" aria-hidden><Kbd>⌘</Kbd><Kbd>S</Kbd></span>
              </span>
            </button>
          </div>
        </div>
      )}

      <Toasts toasts={toasts} raised={dirty && !locked && view === "proposals"} onOpen={open} onClose={dismissToast} />
      <CommandMenu open={cmdOpen} onClose={() => setCmdOpen(false)} commands={commands} />
    </div>
  );
}

function toastFor(a: Activity, p: ProposalWithStats): Toast | null {
  const id = a.id + Math.random();
  const t = String(id);
  switch (a.type) {
    case "created":
      return { id: t, tone: "ink", title: "New proposal from Claude", body: `${p.title} for ${p.client_name}`, slug: p.slug };
    case "edited":
      return { id: t, tone: "ink", title: "Claude revised a proposal", body: `${p.title} is now version ${p.version}`, slug: p.slug };
    case "viewed":
      return { id: t, tone: "plain", title: `${p.client_name} opened the proposal`, body: p.title, slug: p.slug };
    case "changes_requested":
      return { id: t, tone: "ochre", title: `${a.actor} asked for changes`, body: `“${a.detail}”`, slug: p.slug };
    case "approved":
      return {
        id: t,
        tone: "stamp",
        title: `${a.actor} signed`,
        body: `${p.title}, ${formatMoney(totalOf(p), p.currency)}`,
        slug: p.slug,
      };
  }
}

/* =====================================================================
   Sidebar
   ===================================================================== */

function Sidebar(props: {
  view: View;
  setView: (v: View) => void;
  workspaceName: string;
  isDemo: boolean;
  counts: { proposals: number; feedback: number };
  mcpUrl: string;
  copied: boolean;
  onCopyMcp: () => void;
  onSearch: () => void;
  feed: { id: string; slug: string; text: string; at: string; type: string }[];
  now: number;
  onOpen: (slug: string) => void;
}) {
  const items: [View, string, number | null, React.ReactNode][] = [
    ["proposals", "Proposals", props.counts.proposals, <IconDoc key="d" />],
    ["feedback", "Client feedback", props.counts.feedback || null, <IconChat key="c" />],
    ["connect", "Connect Claude", null, <IconPlug key="p" />],
  ];
  return (
    <aside className="sticky top-0 z-20 border-b border-line bg-desk-2/95 backdrop-blur lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between gap-3 px-5 py-4 lg:block lg:px-5 lg:pt-6">
        <a href="/" aria-label="SignOff home">
          <Wordmark size={26} />
        </a>
        <div className="mt-0 lg:mt-5">
          <p className="truncate text-sm font-semibold text-graphite-900">{props.workspaceName}</p>
          {props.isDemo && <p className="text-xs text-ochre-700">Shared demo, anyone can edit</p>}
        </div>
      </div>
      <div className="hidden px-3 lg:block">
        <button
          onClick={props.onSearch}
          className="mt-4 flex w-full items-center gap-2.5 rounded-lg border border-line bg-white/70 px-3 py-2 text-left text-sm text-graphite-500 hover:border-graphite-400"
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <circle cx="7" cy="7" r="4.75" />
            <path d="M10.5 10.5l3 3" strokeLinecap="round" />
          </svg>
          <span className="flex-1">Search</span>
          <span className="flex gap-0.5"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
        </button>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:mt-2 lg:flex-col lg:pb-0" aria-label="Main">
        {items.map(([v, label, count, icon]) => {
          const active = props.view === v;
          return (
            <button
              key={v}
              onClick={() => props.setView(v)}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold transition ${
                active ? "bg-white text-graphite-900 shadow-[0_1px_0_rgba(30,34,48,0.06)] ring-1 ring-line" : "text-graphite-700 hover:bg-white/60"
              }`}
            >
              <span className={active ? "text-ink-600" : "text-graphite-400"}>{icon}</span>
              <span className="flex-1">
                <span className="lg:hidden">{label.replace("Client feedback", "Feedback").replace("Connect Claude", "Connect")}</span>
                <span className="hidden lg:inline">{label}</span>
              </span>
              {count != null && (
                <span
                  className={`tnum rounded-full px-1.5 text-xs ${
                    v === "feedback" ? "bg-ochre-600 py-0.5 font-bold text-white" : "font-medium text-graphite-400"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      {props.feed.length > 0 && (
        <div className="mt-6 hidden min-h-0 flex-1 overflow-hidden px-5 lg:block">
          <p className="flex items-center gap-2 text-xs font-semibold text-graphite-500">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-stamp-600 opacity-50" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-stamp-600" />
            </span>
            Live activity
          </p>
          <ol className="mt-3 space-y-3">
            {props.feed.map((f) => (
              <li key={f.id} className="animate-rise">
                <button onClick={() => props.onOpen(f.slug)} className="group flex w-full gap-2.5 text-left">
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                      f.type === "approved" ? "bg-stamp-600" : f.type === "changes_requested" ? "bg-ochre-600" : f.type === "viewed" ? "bg-graphite-400" : "bg-ink-500"
                    }`}
                    aria-hidden
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-graphite-700 group-hover:text-graphite-900">{f.text}</span>
                    <span className="block text-[11px] text-graphite-400">{timeAgo(f.at, props.now)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="mt-auto hidden p-4 lg:block">
        <div className="rounded-xl border border-line bg-white p-3">
          <p className="text-xs font-semibold text-graphite-700">Your Claude connector</p>
          <code className="mt-1.5 block truncate text-[11px] text-graphite-500" title={props.mcpUrl}>
            {props.mcpUrl.replace(/^https?:\/\//, "")}
          </code>
          <button onClick={props.onCopyMcp} className="mt-2 w-full rounded-md bg-ink-600 py-1.5 text-xs font-semibold text-white hover:bg-ink-700">
            {props.copied ? "Copied" : "Copy MCP URL"}
          </button>
        </div>
        <form action={signOutAction} className="mt-3">
          <button className="text-xs font-medium text-graphite-500 hover:text-graphite-900">
            {props.isDemo ? "Leave demo" : "Sign out of this workspace"}
          </button>
        </form>
      </div>
    </aside>
  );
}

/* =====================================================================
   List row
   ===================================================================== */

function ListRow({
  p,
  active,
  now,
  flashKey,
  onClick,
  index,
  firstPaint,
}: {
  p: ProposalWithStats;
  active: boolean;
  now: number;
  flashKey?: number;
  onClick: () => void;
  index: number;
  firstPaint: boolean;
}) {
  return (
    <li
      className={flashKey ? "animate-flash" : firstPaint ? "animate-rise" : undefined}
      style={firstPaint && !flashKey ? { animationDelay: `${Math.min(index, 10) * 40}ms` } : undefined}
    >
      <button
        onClick={onClick}
        aria-current={active ? "true" : undefined}
        className={`relative block w-full px-4 py-3.5 text-left transition ${active ? "bg-ink-50/60" : "hover:bg-desk/60"}`}
      >
        {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-ink-600" />}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <Monogram name={p.client_name} size={34} />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold leading-snug">{p.client_name}</p>
              <p className="truncate text-sm text-graphite-500">{p.title}</p>
            </div>
          </div>
          <p className="tnum shrink-0 text-[15px] font-semibold">{formatMoney(totalOf(p), p.currency)}</p>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <StatusBadge status={p.status} short />
          <span className="truncate text-xs text-graphite-500">
            {p.status === "Approved" && p.signed_by ? (
              <span className="font-sign text-[12px] text-ink-700">{p.signed_by}</span>
            ) : p.open_feedback > 0 ? (
              <span className="font-semibold text-ochre-700">New feedback</span>
            ) : p.view_count > 0 ? (
              <>Opened {timeAgo(p.last_viewed_at, now)}</>
            ) : (
              <>Not opened yet</>
            )}
          </span>
        </div>
      </button>
    </li>
  );
}

/* =====================================================================
   Detail header + deal tracker
   ===================================================================== */

function DetailHeader({ p, clientUrl, copied, onCopy, now }: { p: ProposalWithStats; clientUrl: string; copied: boolean; onCopy: () => void; now: number }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-4">
        <Monogram name={p.client_name} size={52} />
        <div className="min-w-0">
        <div className="flex items-center gap-2">
          <StatusBadge status={p.status} />
          <span className="tnum rounded-md bg-white px-1.5 py-0.5 text-xs font-semibold text-graphite-500 ring-1 ring-line">v{p.version}</span>
        </div>
        <h2 className="mt-2 text-balance text-[1.6rem] font-bold leading-tight tracking-[-0.02em]">{p.title}</h2>
        <p className="mt-0.5 text-sm text-graphite-500">
          {p.client_name}, created {timeAgo(p.created_at, now)}
        </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={`/p/${p.slug}?preview=1`}
          target="_blank"
          className="rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-semibold text-graphite-700 hover:border-graphite-400"
        >
          Preview as client
        </a>
        <button
          onClick={onCopy}
          title={clientUrl}
          className="rounded-lg bg-ink-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-ink-700"
        >
          {copied ? (
            <span className="flex items-center gap-1.5">
              <Tick /> Link copied
            </span>
          ) : (
            "Copy client link"
          )}
        </button>
      </div>
    </div>
  );
}

function Tracker({ p, feedback, now }: { p: ProposalWithStats; feedback: Feedback[]; now: number }) {
  const hadChanges = feedback.length > 0;
  const steps: { label: string; detail: string; state: "done" | "current" | "todo" | "warn" }[] = [
    { label: "Created", detail: timeAgo(p.created_at, now), state: "done" },
    {
      label: "Opened",
      detail: p.view_count ? `${p.view_count} view${p.view_count === 1 ? "" : "s"}, last ${timeAgo(p.last_viewed_at, now)}` : "Not yet",
      state: p.view_count ? "done" : p.status === "Approved" ? "done" : "current",
    },
    {
      label: "Changes",
      detail:
        p.status === "Changes Requested" ? "Waiting on your revision" : hadChanges ? `Revised to v${p.version}` : p.status === "Approved" ? "None needed" : "None so far",
      state: p.status === "Changes Requested" ? "warn" : hadChanges || p.status === "Approved" ? "done" : "todo",
    },
    {
      label: "Signed",
      detail: p.status === "Approved" ? `${p.signed_by}, ${timeAgo(p.signed_at, now)}` : "Waiting",
      state: p.status === "Approved" ? "done" : p.view_count && p.status === "Pending" ? "current" : "todo",
    },
  ];
  return (
    <ol className="paper relative mt-5 grid grid-cols-2 gap-y-4 overflow-hidden rounded-xl px-4 py-4 sm:grid-cols-4 sm:px-5" aria-label="Deal progress">
      <ProgressLine steps={steps.map((x) => x.state)} />
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3 pr-3">
          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              s.state === "done"
                ? "relative z-[1] animate-pop bg-stamp-600 text-white"
                : s.state === "warn"
                  ? "relative z-[1] bg-ochre-600 text-white"
                  : s.state === "current"
                    ? "relative z-[1] bg-white text-ink-600 ring-2 ring-ink-600"
                    : "relative z-[1] bg-desk text-graphite-400 ring-1 ring-line"
            }`}
            aria-hidden
          >
            {s.state === "done" ? "✓" : s.state === "warn" ? "!" : i + 1}
          </span>
          <div className="relative z-[1] -ml-3 min-w-0 bg-white pl-3 pr-3">
            <p className={`text-sm font-semibold ${s.state === "todo" ? "text-graphite-400" : "text-graphite-900"}`}>{s.label}</p>
            <p className="line-clamp-2 text-xs leading-snug text-graphite-500">{s.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Thin line behind the tracker that fills up to the furthest finished step. */
function ProgressLine({ steps }: { steps: string[] }) {
  const last = steps.reduce((acc, s, i) => (s === "done" || s === "warn" ? i : acc), 0);
  const [w, setW] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setW(last / (steps.length - 1)));
    return () => cancelAnimationFrame(id);
  }, [last, steps.length]);
  return (
    <span aria-hidden className="pointer-events-none absolute left-[calc(1.25rem+12px)] right-[calc(25%-12px)] top-[29px] hidden h-0.5 bg-line sm:block">
      <span
        className="block h-full bg-stamp-600 transition-[width] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
        style={{ width: `${(w * 100).toFixed(1)}%` }}
      />
    </span>
  );
}

/* =====================================================================
   Editor
   ===================================================================== */

function Editor({
  draft,
  locked,
  set,
  setItem,
  p,
  onDelete,
  pending,
}: {
  draft: Draft;
  locked: boolean;
  set: <K extends keyof Draft>(k: K, v: Draft[K]) => void;
  setItem: (i: number, patch: Partial<LineItem>) => void;
  p: ProposalWithStats;
  onDelete?: () => void;
  pending: boolean;
}) {
  const totals = computeTotals(draft.line_items, draft.tax_rate);
  return (
    <div className="mt-5 space-y-5">
      {locked && (
        <div className="paper relative overflow-hidden rounded-xl p-5">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-sm text-graphite-500">Signed for {p.client_name} by</p>
              <p className="mt-1 font-sign text-3xl leading-[1.6] text-ink-700">{p.signed_by}</p>
              <div className="mt-1 h-px w-64 max-w-full bg-graphite-400" />
              <p className="mt-2 text-xs text-graphite-500">
                {fmtDateTime(p.signed_at!)} IST, version {p.version}
                {p.signed_ip ? `, IP ${p.signed_ip}` : ""}
              </p>
            </div>
            <p className="max-w-xs text-sm text-graphite-500">
              This proposal is locked. Nobody can change the scope or price the client agreed to, including Claude.
            </p>
          </div>
          <span className="pointer-events-none absolute right-5 top-4 rotate-[-8deg] rounded-md border-2 border-stamp-600 px-2.5 py-1 text-sm font-bold tracking-wide text-stamp-600 opacity-80">
            Approved
          </span>
        </div>
      )}

      <fieldset disabled={locked} className="space-y-5">
        <Section title="Basics">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Proposal title">
              <input className="field" value={draft.title} onChange={(e) => set("title", e.target.value)} />
            </Field>
            <Field label="Client">
              <input className="field" value={draft.client_name} onChange={(e) => set("client_name", e.target.value)} />
            </Field>
          </div>
          <Field label="Overview" hint="What the client gets and why it matters">
            <textarea rows={3} className="field" value={draft.overview} onChange={(e) => set("overview", e.target.value)} />
          </Field>
        </Section>

        <Section title="Scope">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Deliverables" hint="One per line, start with a dash">
              <textarea rows={6} className="field" value={draft.deliverables} onChange={(e) => set("deliverables", e.target.value)} />
            </Field>
            <Field label="Timeline">
              <textarea rows={6} className="field" value={draft.timeline} onChange={(e) => set("timeline", e.target.value)} />
            </Field>
          </div>
        </Section>

        <Section
          title="Pricing"
          aside={
            <div className="flex items-center gap-3 text-sm text-graphite-500">
              <label className="flex items-center gap-1.5">
                Currency
                <select className="field !w-auto !py-1" value={draft.currency} onChange={(e) => set("currency", e.target.value)}>
                  {Array.from(new Set([draft.currency, ...CURRENCIES])).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                Tax
                <span className="relative">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    className="field tnum !w-20 !py-1 pr-6 text-right"
                    value={draft.tax_rate}
                    onChange={(e) => set("tax_rate", Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs">%</span>
                </span>
              </label>
            </div>
          }
        >
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-desk/60 text-left text-xs text-graphite-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Item</th>
                  <th className="w-20 px-2 py-2 text-right font-semibold">Qty</th>
                  <th className="w-32 px-2 py-2 text-right font-semibold">Rate</th>
                  <th className="w-32 px-3 py-2 text-right font-semibold">Amount</th>
                  <th className="w-9" aria-label="Remove" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {draft.line_items.map((it, i) => (
                  <tr key={i} className="group">
                    <td className="px-1.5 py-1">
                      <input className={cell} value={it.description} placeholder="What is this for?" aria-label="Item description" onChange={(e) => setItem(i, { description: e.target.value })} />
                    </td>
                    <td className="px-1 py-1">
                      <input type="number" min={0} className={`${cell} tnum text-right`} aria-label="Quantity" value={it.quantity} onChange={(e) => setItem(i, { quantity: Number(e.target.value) || 0 })} />
                    </td>
                    <td className="px-1 py-1">
                      <input type="number" min={0} className={`${cell} tnum text-right`} aria-label="Rate" value={it.unit_price} onChange={(e) => setItem(i, { unit_price: Number(e.target.value) || 0 })} />
                    </td>
                    <td className="tnum px-3 py-1 text-right font-semibold">{formatMoney(it.quantity * it.unit_price, draft.currency)}</td>
                    <td className="pr-2 text-center">
                      {!locked && (
                        <button
                          type="button"
                          aria-label={`Remove ${it.description || "item"}`}
                          onClick={() => set("line_items", draft.line_items.filter((_, j) => j !== i))}
                          className="-m-1 rounded-md p-2.5 text-graphite-400 opacity-100 transition hover:bg-desk hover:text-ochre-700 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                            <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                          </svg>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap items-start justify-between gap-4 border-t border-line bg-desk/30 px-3 py-3">
              {!locked ? (
                <button
                  type="button"
                  onClick={() => set("line_items", [...draft.line_items, { description: "", quantity: 1, unit_price: 0 }])}
                  className="rounded-md px-2 py-1 text-sm font-semibold text-ink-600 hover:bg-ink-50"
                >
                  + Add line item
                </button>
              ) : (
                <span />
              )}
              <dl className="tnum min-w-[240px] space-y-1 text-sm">
                <div className="flex justify-between text-graphite-500">
                  <dt>Subtotal</dt>
                  <dd>{formatMoney(totals.subtotal, draft.currency)}</dd>
                </div>
                <div className="flex justify-between text-graphite-500">
                  <dt>{draft.currency === "INR" ? "GST" : "Tax"} {draft.tax_rate}%</dt>
                  <dd>{formatMoney(totals.tax, draft.currency)}</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-1.5 text-lg font-bold">
                  <dt>Total</dt>
                  <dd>{formatMoney(totals.total, draft.currency)}</dd>
                </div>
              </dl>
            </div>
          </div>
          <Field label="Payment terms">
            <input className="field" value={draft.payment_terms} placeholder="For example: 50% upfront, 50% on delivery" onChange={(e) => set("payment_terms", e.target.value)} />
          </Field>
        </Section>
      </fieldset>

      <div className="flex justify-end pt-1">
        {onDelete ? (
          <button onClick={onDelete} disabled={pending} className="rounded-md px-3 py-2 text-sm font-medium text-graphite-400 hover:bg-white hover:text-ochre-700">
            Delete proposal
          </button>
        ) : (
          <p className="text-xs text-graphite-400">Deleting is turned off in the shared demo.</p>
        )}
      </div>
    </div>
  );
}

const cell =
  "w-full rounded-md border border-transparent bg-transparent px-2 py-1.5 outline-none transition hover:border-line focus:border-ink-500 focus:bg-white focus:ring-2 focus:ring-ink-100 disabled:hover:border-transparent";

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="paper space-y-4 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-bold tracking-[-0.01em]">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-semibold text-graphite-700">
        {label}
        {hint && <span className="text-xs font-normal text-graphite-400">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/* =====================================================================
   Activity tab
   ===================================================================== */

function ActivityView({ activity, feedback, now, p }: { activity: Activity[]; feedback: Feedback[]; now: number; p: ProposalWithStats }) {
  return (
    <div className="mt-5 grid gap-5 md:grid-cols-[1fr_300px]">
      <section className="paper rounded-xl p-5">
        <h3 className="text-base font-bold">Timeline</h3>
        <ol className="mt-4 space-y-4">
          {activity.map((a) => (
            <li key={a.id} className="flex gap-3">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dot[a.type]}`} aria-hidden />
              <div className="min-w-0">
                <p className="text-sm text-graphite-900">{describe(a)}</p>
                <p className="text-xs text-graphite-500">
                  {timeAgo(a.created_at, now)}, {fmtDateTime(a.created_at)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <div className="space-y-5">
        <section className="paper rounded-xl p-5">
          <h3 className="text-base font-bold">Client engagement</h3>
          <p className="tnum mt-3 text-3xl font-bold">{p.view_count}</p>
          <p className="text-sm text-graphite-500">
            {p.view_count === 1 ? "view" : "views"}
            {p.last_viewed_at ? `, last ${timeAgo(p.last_viewed_at, now)}` : ""}
          </p>
          <p className="mt-3 text-xs text-graphite-400">Your own previews are not counted.</p>
        </section>
        {feedback.length > 0 && (
          <section className="paper rounded-xl p-5">
            <h3 className="text-base font-bold">Feedback</h3>
            <ul className="mt-3 space-y-4">
              {feedback.map((f) => (
                <li key={f.id}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{f.author}</span>
                    <span className={`text-xs font-semibold ${f.resolved ? "text-stamp-700" : "text-ochre-700"}`}>
                      {f.resolved ? "Resolved" : "Open"} on v{f.version}
                    </span>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-graphite-700">“{f.message}”</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

const dot: Record<string, string> = {
  created: "bg-ink-500",
  edited: "bg-ink-400",
  viewed: "bg-graphite-400",
  changes_requested: "bg-ochre-600",
  approved: "bg-stamp-600",
};

function describe(a: Activity) {
  switch (a.type) {
    case "created":
      return a.actor === "Claude" ? "Claude created the proposal" : `${a.actor} created the proposal`;
    case "edited":
      return `${a.actor === "Claude" ? "Claude revised it" : "You edited it"}: ${a.detail.replace(/^v(\d+):/, "version $1,")}`;
    case "viewed":
      return "Client opened the link";
    case "changes_requested":
      return `${a.actor} asked for changes: “${a.detail}”`;
    case "approved":
      return `${a.actor} signed (${a.detail.replace("v", "version ")})`;
  }
}

/* =====================================================================
   Feedback inbox
   ===================================================================== */

function FeedbackView({ feedback, now, open, copy, copied }: { feedback: FeedbackRow[]; now: number; open: (s: string) => void; copy: (t: string, l: string) => void; copied: string | null }) {
  const openOnes = feedback.filter((f) => !f.resolved);
  const resolved = feedback.filter((f) => f.resolved);
  return (
    <div className="mx-auto max-w-3xl px-5 py-6 lg:px-8">
      <h1 className="text-balance text-2xl font-bold tracking-[-0.02em]">Client feedback</h1>
      <p className="mt-1 text-sm text-graphite-500">Change requests clients left on their proposal links.</p>

      {openOnes.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-100 bg-ink-50 px-4 py-3">
          <p className="text-sm text-ink-800">Let Claude handle all of them at once.</p>
          <button
            onClick={() => copy("Check my SignOff client feedback and revise each proposal to address it.", "askall")}
            className="rounded-lg bg-ink-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-ink-700"
          >
            {copied === "askall" ? "Prompt copied" : "Copy prompt for Claude"}
          </button>
        </div>
      )}

      <h2 className="mt-8 text-sm font-bold text-graphite-700">Needs a revision ({openOnes.length})</h2>
      {openOnes.length === 0 ? (
        <p className="paper mt-3 rounded-xl px-5 py-8 text-center text-sm text-graphite-500">You&apos;re all caught up.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {openOnes.map((f) => (
            <FeedbackCard key={f.id} f={f} now={now} onOpen={() => open(f.slug)} />
          ))}
        </ul>
      )}
      {resolved.length > 0 && (
        <>
          <h2 className="mt-8 text-sm font-bold text-graphite-700">Resolved ({resolved.length})</h2>
          <ul className="mt-3 space-y-3 opacity-80">
            {resolved.map((f) => (
              <FeedbackCard key={f.id} f={f} now={now} onOpen={() => open(f.slug)} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function FeedbackCard({ f, now, onOpen }: { f: FeedbackRow; now: number; onOpen: () => void }) {
  return (
    <li>
      <button onClick={onOpen} className="paper block w-full rounded-xl p-4 text-left transition hover:border-graphite-400">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">
            {f.client_name} <span className="font-normal text-graphite-500">on {f.title}</span>
          </p>
          <span className={`text-xs font-semibold ${f.resolved ? "text-stamp-700" : "text-ochre-700"}`}>
            {f.resolved ? "Resolved" : timeAgo(f.created_at, now)}
          </span>
        </div>
        <p className="mt-2 text-[15px] leading-relaxed">“{f.message}”</p>
        <p className="mt-1.5 text-xs text-graphite-500">
          {f.author}, about version {f.version}
        </p>
      </button>
    </li>
  );
}

/* =====================================================================
   Connect view + empty state
   ===================================================================== */

function ConnectView({
  mcpUrl,
  dashboardLink,
  isDemo,
  welcome,
  hasProposals,
  copy,
  copied,
  goProposals,
}: {
  mcpUrl: string;
  dashboardLink: string;
  isDemo: boolean;
  welcome: boolean;
  hasProposals: boolean;
  copy: (t: string, l: string) => void;
  copied: string | null;
  goProposals: () => void;
}) {
  const prompts = [
    "Here are my notes from a call with Acme Corp: new website, 5 pages, mobile first, 3 weeks, ₹65,000 plus GST, half upfront. Create a SignOff proposal.",
    "Check my SignOff client feedback and revise the proposals.",
    "Which SignOff proposals haven't been opened yet?",
  ];
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 lg:px-8">
      {welcome && <p className="mb-2 text-sm font-semibold text-stamp-700">Your workspace is ready.</p>}
      <h1 className="text-balance text-2xl font-bold tracking-[-0.02em]">Connect Claude to SignOff</h1>
      <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-graphite-500">
        Takes about a minute. After this, Claude can create proposals here, read client feedback and send revisions, all from your chat.
      </p>

      <ol className="mt-7 space-y-4">
        <Step n={1} title="Open connectors in Claude">
          On claude.ai or the desktop app go to <b>Settings</b>, then <b>Connectors</b>, then <b>Add custom connector</b>.
        </Step>
        <Step n={2} title="Paste your SignOff URL">
          <span>Name it SignOff and paste this URL{isDemo ? " (this is the shared demo workspace)" : ""}:</span>
          <span className="mt-3 flex flex-col gap-2 sm:flex-row">
            <code className="flex-1 truncate rounded-lg border border-line bg-desk/60 px-3 py-2.5 text-[13px] text-graphite-700">{mcpUrl}</code>
            <button onClick={() => copy(mcpUrl, "mcpc")} className="rounded-lg bg-ink-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink-700">
              {copied === "mcpc" ? "Copied" : "Copy URL"}
            </button>
          </span>
        </Step>
        <Step n={3} title="Ask Claude for a proposal">
          <span>Start a new chat, check SignOff is switched on in the tools menu, and try one of these:</span>
          <span className="mt-3 block space-y-2">
            {prompts.map((p, i) => (
              <button
                key={i}
                onClick={() => copy(p, `p${i}`)}
                className="flex w-full items-start justify-between gap-3 rounded-lg border border-line bg-white px-3 py-2.5 text-left text-sm text-graphite-700 hover:border-ink-400"
              >
                <span>{p}</span>
                <span className="shrink-0 text-xs font-semibold text-ink-600">{copied === `p${i}` ? "Copied" : "Copy"}</span>
              </button>
            ))}
          </span>
        </Step>
      </ol>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button onClick={goProposals} className="rounded-lg bg-graphite-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-graphite-700">
          {hasProposals ? "Go to proposals" : "I'm connected, show my proposals"}
        </button>
        {!isDemo && (
          <button onClick={() => copy(dashboardLink, "dash")} className="rounded-lg px-3 py-2.5 text-sm font-semibold text-graphite-700 hover:bg-white">
            {copied === "dash" ? "Dashboard link copied" : "Copy dashboard link for other devices"}
          </button>
        )}
      </div>
      {!isDemo && <p className="mt-2 text-xs text-graphite-400">Keep the dashboard link private. Anyone with it can open this workspace.</p>}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="paper flex gap-4 rounded-xl p-5">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-50 text-sm font-bold text-ink-700 ring-1 ring-ink-100">{n}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <div className="mt-1 text-sm leading-relaxed text-graphite-500">{children}</div>
      </div>
    </li>
  );
}

function EmptyProposals({ onConnect }: { onConnect: () => void }) {
  return (
    <div className="paper mt-6 flex flex-col items-center rounded-xl px-6 py-16 text-center">
      <p className="text-lg font-bold">No proposals yet</p>
      <p className="mt-1 max-w-sm text-sm text-graphite-500">
        Ask Claude to create one from your meeting notes. It will appear here within a few seconds.
      </p>
      <button onClick={onConnect} className="mt-5 rounded-lg bg-ink-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink-700">
        Connect Claude
      </button>
    </div>
  );
}

/* =====================================================================
   Toasts
   ===================================================================== */

function Toasts({ toasts, raised, onOpen, onClose }: { toasts: Toast[]; raised: boolean; onOpen: (slug: string) => void; onClose: (id: string) => void }) {
  return (
    <div className={`pointer-events-none fixed right-4 top-3 z-40 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2 sm:top-auto ${raised ? "sm:bottom-24" : "sm:bottom-6"}`} aria-live="polite">
      {toasts.map((t) => (
        <SwipeToast key={t.id} t={t} onOpen={onOpen} onClose={onClose} />
      ))}
    </div>
  );
}

/** A toast you can flick away sideways (touch or mouse); it snaps back if you let go early. */
function SwipeToast({ t, onOpen, onClose }: { t: Toast; onOpen: (slug: string) => void; onClose: (id: string) => void }) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const moved = useRef(false);
  return (
    <div
      className="paper pointer-events-auto flex animate-toast-in touch-pan-y select-none overflow-hidden rounded-xl"
      style={{
        transform: `translateX(${dx}px)`,
        opacity: 1 - Math.min(Math.abs(dx) / 220, 0.7),
        transition: dragging ? "none" : "transform 220ms cubic-bezier(0.2,0.9,0.3,1), opacity 220ms",
      }}
      onPointerDown={(e) => {
        start.current = e.clientX;
        moved.current = false;
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (start.current == null) return;
        const d = e.clientX - start.current;
        if (Math.abs(d) > 4) {
          moved.current = true;
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        }
        setDx(d);
      }}
      onPointerUp={() => {
        setDragging(false);
        start.current = null;
        if (Math.abs(dx) > 90) {
          setDx(dx > 0 ? 420 : -420);
          setTimeout(() => onClose(t.id), 180);
        } else setDx(0);
      }}
      onPointerCancel={() => {
        setDragging(false);
        start.current = null;
        setDx(0);
      }}
    >
      <span
        className={`w-1 shrink-0 ${t.tone === "stamp" ? "bg-stamp-600" : t.tone === "ochre" ? "bg-ochre-600" : t.tone === "ink" ? "bg-ink-600" : "bg-graphite-400"}`}
        aria-hidden
      />
      <button
        className="min-w-0 flex-1 px-4 py-3 text-left"
        onClick={() => {
          if (!moved.current && t.slug) onOpen(t.slug);
        }}
      >
        <p className="flex items-center gap-2 text-sm font-semibold">
          {t.tone === "stamp" && (
            <span className="animate-stamp inline-block rounded border-2 border-stamp-600 px-1 text-[10px] font-extrabold leading-4 text-stamp-600">Signed</span>
          )}
          {t.title}
        </p>
        <p className="mt-0.5 line-clamp-2 text-sm text-graphite-500">{t.body}</p>
      </button>
      {t.action && (
        <button
          onClick={() => !moved.current && t.action!.run()}
          className="my-2 shrink-0 self-center rounded-lg px-3 py-2 text-sm font-bold text-ink-600 hover:bg-ink-50"
        >
          {t.action.label}
        </button>
      )}
      <button
        onClick={() => onClose(t.id)}
        aria-label="Dismiss"
        className="flex w-11 shrink-0 items-center justify-center text-graphite-400 hover:bg-desk/60 hover:text-graphite-900"
      >
        <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden>
          <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/* =====================================================================
   Icons (16px outline)
   ===================================================================== */

function IconDoc() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M4 1.75h5.5L12.5 4.75v9.5H4z" strokeLinejoin="round" />
      <path d="M6 8h4.5M6 10.75h4.5" strokeLinecap="round" />
    </svg>
  );
}
function IconChat() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M2.25 3.25h11.5v7.5H7.5l-3 2.5v-2.5H2.25z" strokeLinejoin="round" />
    </svg>
  );
}
function IconPlug() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M5.5 1.75v3M10.5 1.75v3M3.75 4.75h8.5v2.5a4.25 4.25 0 01-8.5 0zM8 11.5v2.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
