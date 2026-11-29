import Link from "next/link";
import { createWorkspaceAction } from "./actions";
import { currentWorkspace } from "@/lib/session";
import { SAMPLE_SLUG } from "@/lib/seed";
import { Wordmark } from "@/components/Logo";

export const dynamic = "force-dynamic";

const steps = [
  ["Talk to Claude", "Paste call notes or an email thread and ask for a proposal. Claude writes the scope, line items and terms."],
  ["Check it in SignOff", "It lands in your dashboard a few seconds later. Change anything; totals and GST recalculate."],
  ["Send one link", "Your client reads it on any phone, no login. You see the moment they open it."],
  ["Get the signature", "They sign with their name, or ask for changes. Claude revises, they sign version 2."],
];

const compare: [string, string, string][] = [
  ["Where the proposal lives", "A PDF or a chat message", "A live link that always shows the latest version"],
  ["Knowing if the client read it", "You ask them", "Views and last opened, per proposal"],
  ["Client wants changes", "WhatsApp back and forth, new PDF", "They comment on the link, Claude revises it"],
  ["Proof of agreement", "“Ok done 👍”", "Typed signature, time, IP and a locked version"],
  ["Totals and GST", "Whatever the model wrote", "Calculated by SignOff, every time"],
];

export default async function Landing({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const ws = await currentWorkspace().catch(() => null);

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Wordmark />
        <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-3">
          <a href="#how" className="hidden rounded-lg px-3 py-2 text-graphite-700 hover:bg-white sm:inline">How it works</a>
          <a href="#pricing" className="hidden rounded-lg px-3 py-2 text-graphite-700 hover:bg-white sm:inline">Pricing</a>
          {ws && (
            <Link href="/dashboard" className="rounded-lg px-3 py-2 text-ink-600 hover:bg-white">My dashboard</Link>
          )}
          <a href="/demo" className="rounded-lg bg-white px-4 py-2 text-graphite-900 ring-1 ring-line hover:ring-graphite-400">Try the demo</a>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
        <div>
          <h1 className="max-w-[14ch] text-[2.6rem] font-bold leading-[1.02] tracking-[-0.04em] text-graphite-900 sm:text-[3.6rem]">
            Proposals your clients sign the same day.
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-graphite-700">
            Tell Claude about the call. It writes the proposal and sends it to SignOff. You share one link, and your client signs
            it or asks for changes. No PDFs, no chasing on WhatsApp.
          </p>

          <form action={createWorkspaceAction} className="mt-8 flex max-w-md flex-col gap-2 sm:flex-row">
            <label htmlFor="biz" className="sr-only">Your business name</label>
            <input id="biz" name="name" required maxLength={80} placeholder="Your business name" className="field !py-3.5 !text-base sm:flex-1" />
            <button className="rounded-xl bg-ink-600 px-6 py-3.5 font-bold text-white hover:bg-ink-700">Start free</button>
          </form>
          {error === "workspace" && <p className="mt-2 text-sm font-medium text-ochre-700">That workspace link isn&apos;t valid. Start a new one or open the demo.</p>}
          <p className="mt-4 text-sm text-graphite-500">
            No signup or card. You can also{" "}
            <a href="/demo" className="font-semibold text-ink-600 underline decoration-ink-200 underline-offset-4 hover:decoration-ink-600">open the demo workspace</a>{" "}
            or{" "}
            <Link href={`/p/${SAMPLE_SLUG}?preview=1`} className="font-semibold text-ink-600 underline decoration-ink-200 underline-offset-4 hover:decoration-ink-600">see what a client sees</Link>.
          </p>
        </div>

        {/* The memorable bit: a proposal that gets signed */}
        <div className="relative mx-auto w-full max-w-[470px]" aria-hidden>
          <div className="absolute -left-4 top-6 hidden h-[88%] w-full rotate-[-3deg] rounded-2xl border border-line bg-white/60 sm:block" />
          <div className="paper relative rounded-2xl p-7 sm:p-8">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-graphite-500">Proposal for Acme Corp</p>
              <p className="tnum text-xs text-graphite-400">Version 2</p>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-[-0.02em]">Website Redesign 2027</p>
            <table className="tnum mt-5 w-full text-sm">
              <tbody className="divide-y divide-line-soft">
                {[
                  ["UX and visual design", "₹25,000"],
                  ["Development, 6 pages", "₹30,000"],
                  ["CMS setup and training", "₹10,000"],
                ].map(([a, b]) => (
                  <tr key={a}>
                    <td className="py-2 text-graphite-700">{a}</td>
                    <td className="py-2 text-right font-semibold">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="tnum mt-2 flex justify-between border-t border-graphite-900 pt-2 font-bold">
              <span>Total incl. GST</span>
              <span>₹76,700</span>
            </div>
            <div className="relative mt-8">
              <p className="font-sign animate-sign text-[34px] leading-[1.7] text-ink-700 [animation-delay:500ms]">Priya Sharma</p>
              <div className="h-px bg-graphite-400" />
              <p className="mt-1.5 text-xs text-graphite-500">Signed for Acme Corp, 2 hours after it was sent</p>
              <span className="animate-stamp absolute -top-1 right-0 rounded-lg border-[3px] border-stamp-600 px-3 py-1 text-base font-extrabold text-stamp-600 [animation-delay:1400ms]">
                Approved
              </span>
            </div>
          </div>
          <div className="paper absolute -bottom-16 right-3 hidden max-w-[270px] rounded-xl px-4 py-3 sm:block">
            <p className="text-xs font-semibold text-ink-700">Claude, via SignOff</p>
            <p className="mt-0.5 text-sm text-graphite-700">Proposal created for Acme Corp. Here&apos;s the link to send them.</p>
          </div>
        </div>
      </section>

      {/* How it works: a real sequence */}
      <section id="how" className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <h2 className="text-3xl font-bold tracking-[-0.03em]">How it works</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-4 md:gap-6">
            {steps.map(([h, d], i) => (
              <li key={h} className="relative">
                <div className="flex items-center gap-3">
                  <span className="tnum flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-600 text-sm font-bold text-white">{i + 1}</span>
                  {i < steps.length - 1 && <span className="hidden h-px flex-1 bg-line md:block" />}
                </div>
                <h3 className="mt-4 text-lg font-bold">{h}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-graphite-500">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Claude alone vs Claude + SignOff */}
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <h2 className="max-w-xl text-3xl font-bold tracking-[-0.03em]">Claude writes the proposal. SignOff gets it signed.</h2>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-graphite-500">
          Your Claude plan already pays for the writing, so SignOff runs no AI of its own. It does the part a chat can&apos;t: stay online for your client.
        </p>
        <div className="paper mt-8 overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[640px] text-left text-[15px]">
            <thead>
              <tr className="border-b border-line">
                <th className="w-[28%] px-6 py-4" />
                <th className="w-[32%] px-6 py-4 text-sm font-semibold text-graphite-500">Claude on its own</th>
                <th className="px-6 py-4 text-sm font-semibold text-ink-700">Claude with SignOff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {compare.map(([k, a, b]) => (
                <tr key={k}>
                  <th scope="row" className="px-6 py-4 font-semibold text-graphite-900">{k}</th>
                  <td className="px-6 py-4 text-graphite-500">{a}</td>
                  <td className="px-6 py-4 font-medium text-graphite-900">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-line bg-white">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <h2 className="text-3xl font-bold tracking-[-0.03em]">Pricing</h2>
          <div className="mt-8 grid max-w-3xl gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-line p-6">
              <p className="font-bold">Free</p>
              <p className="tnum mt-3 text-4xl font-bold tracking-[-0.03em]">₹0</p>
              <p className="mt-3 text-[15px] leading-relaxed text-graphite-500">3 proposals a month, with SignOff branding on the client page.</p>
            </div>
            <div className="rounded-2xl border-2 border-ink-600 p-6">
              <p className="font-bold text-ink-700">Pro</p>
              <p className="tnum mt-3 text-4xl font-bold tracking-[-0.03em]">
                ₹499<span className="text-base font-medium tracking-normal text-graphite-500"> a month</span>
              </p>
              <p className="mt-3 text-[15px] leading-relaxed text-graphite-500">Unlimited proposals, your own logo, alerts when clients open or sign, and an invoice on every signature.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-10 text-sm text-graphite-500 sm:px-8">
        <Wordmark size={22} />
        <p>Made in Bengaluru for freelancers and agencies. Works with Claude through MCP.</p>
      </footer>
    </div>
  );
}
