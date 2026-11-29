import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPublicProposal, listFeedback, recordView, totalsOf } from "@/lib/proposals";
import { formatMoney } from "@/lib/money";
import { Markdownish } from "@/components/Markdownish";
import ClientActions from "@/components/ClientActions";
import PrintButton from "@/components/PrintButton";
import MobileSignBar from "@/components/MobileSignBar";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const p = await getPublicProposal(slug).catch(() => null);
  return {
    title: p ? `${p.title} · Proposal for ${p.client_name}` : "Proposal not found",
    robots: { index: false },
  };
}

const date = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const dateTime = (d: string) =>
  new Date(d).toLocaleString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

export default async function ProposalPage({ params, searchParams }: Params) {
  const { slug } = await params;
  const { preview } = await searchParams;
  const p = await getPublicProposal(slug);
  if (!p) notFound();
  const isPreview = preview === "1";
  if (!isPreview && p.status !== "Approved") await recordView(p.id).catch(() => {});

  const feedback = await listFeedback(p.id);
  const open = feedback.find((f) => !f.resolved);
  const lastResolved = feedback.find((f) => f.resolved);
  const t = totalsOf(p);
  const approved = p.status === "Approved";
  const expired = !approved && !!p.valid_until && new Date(p.valid_until) < new Date();
  const canAct = !approved && p.status === "Pending" && !expired;

  return (
    <div className="min-h-screen pb-28 pt-6 print:p-0 sm:pb-16 sm:pt-10">
      {isPreview && (
        <div className="mx-auto mb-5 max-w-[760px] px-4 print:hidden">
          <p className="rounded-lg bg-graphite-900 px-4 py-2.5 text-center text-sm text-white">
            Preview: this is exactly what your client sees. Your visits aren&apos;t counted and signing is off.
          </p>
        </div>
      )}

      <div className="mx-auto max-w-[760px] px-4 print:max-w-none print:px-0">
        <div className="mb-3 flex items-center justify-between print:hidden">
          <p className="text-sm text-graphite-500">
            Sent by <span className="font-semibold text-graphite-900">{p.sender_name}</span>
          </p>
          <PrintButton />
        </div>

        <article className="paper overflow-hidden rounded-2xl">
          {/* Letterhead */}
          <header className="px-7 pb-8 pt-9 sm:px-12 sm:pt-12">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-semibold text-graphite-500">Proposal for {p.client_name}</p>
              <span className="tnum rounded-md bg-desk px-2 py-0.5 text-xs font-semibold text-graphite-500">Version {p.version}</span>
            </div>
            <h1 className="mt-4 text-[2rem] font-bold leading-[1.1] tracking-[-0.03em] text-graphite-900 sm:text-[2.6rem]">{p.title}</h1>
            <p className="mt-4 text-sm text-graphite-500">
              Prepared by {p.sender_name} on {date(p.created_at)}
              {p.valid_until && !approved && <>. Valid until {date(p.valid_until)}.</>}
            </p>
          </header>

          {p.version > 1 && lastResolved && !open && !approved && (
            <div className="mx-7 mb-6 rounded-xl border border-ink-100 bg-ink-50 px-4 py-3 text-sm leading-relaxed text-ink-800 sm:mx-12 print:hidden">
              <b>Updated to version {p.version}</b> based on your note: “{lastResolved.message}”
            </div>
          )}

          {/* Summary strip */}
          <dl className="mx-7 grid grid-cols-1 divide-y divide-line-soft rounded-xl border border-line sm:mx-12 sm:grid-cols-[1.1fr_1.4fr_1fr] sm:divide-x sm:divide-y-0">
            <div className="px-4 py-3.5">
              <dt className="text-xs font-medium text-graphite-500">Total</dt>
              <dd className="tnum mt-0.5 text-xl font-bold">{t.total_formatted}</dd>
            </div>
            <div className="px-4 py-3.5">
              <dt className="text-xs font-medium text-graphite-500">Timeline</dt>
              <dd className="mt-0.5 line-clamp-2 text-sm font-medium text-graphite-900">{p.timeline.split("\n")[0] || "To be agreed"}</dd>
            </div>
            <div className="px-4 py-3.5">
              <dt className="text-xs font-medium text-graphite-500">Status</dt>
              <dd
                className={`mt-0.5 text-sm font-semibold ${
                  approved ? "text-stamp-700" : p.status === "Changes Requested" ? "text-ochre-700" : "text-ink-700"
                }`}
              >
                {approved ? "Signed" : p.status === "Changes Requested" ? "Being revised" : expired ? "Expired" : "Waiting for your signature"}
              </dd>
            </div>
          </dl>

          <div className="space-y-10 px-7 py-10 sm:px-12">
            {p.overview && (
              <Section title="Overview">
                <Markdownish text={p.overview} className="text-[16px] leading-[1.7] text-graphite-700" />
              </Section>
            )}
            {p.deliverables && (
              <Section title="What you get">
                <Markdownish text={p.deliverables} className="text-[16px] leading-[1.7] text-graphite-700" />
              </Section>
            )}
            {p.timeline && (
              <Section title="Timeline">
                <Markdownish text={p.timeline} className="text-[16px] leading-[1.7] text-graphite-700" />
              </Section>
            )}
            <Section title="Investment">
              <table className="w-full text-[15px]">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-graphite-500">
                    <th className="pb-2 font-semibold">Item</th>
                    <th className="pb-2 text-right font-semibold">Qty</th>
                    <th className="hidden pb-2 text-right font-semibold sm:table-cell">Rate</th>
                    <th className="pb-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {p.line_items.map((i, k) => (
                    <tr key={k}>
                      <td className="py-3 pr-3 text-graphite-900">{i.description}</td>
                      <td className="tnum py-3 text-right text-graphite-500">{i.quantity}</td>
                      <td className="tnum hidden py-3 pl-3 text-right text-graphite-500 sm:table-cell">{formatMoney(i.unit_price, p.currency)}</td>
                      <td className="tnum py-3 pl-3 text-right font-semibold">{formatMoney(i.quantity * i.unit_price, p.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="tnum ml-auto mt-3 max-w-[300px] space-y-1.5 border-t border-line pt-3 text-[15px]">
                <div className="flex justify-between text-graphite-500">
                  <dt>Subtotal</dt>
                  <dd>{formatMoney(t.subtotal, p.currency)}</dd>
                </div>
                {p.tax_rate > 0 && (
                  <div className="flex justify-between text-graphite-500">
                    <dt>
                      {p.currency === "INR" ? "GST" : "Tax"} {p.tax_rate}%
                    </dt>
                    <dd>{formatMoney(t.tax, p.currency)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-graphite-900 pt-2 text-xl font-bold text-graphite-900">
                  <dt>Total</dt>
                  <dd>{t.total_formatted}</dd>
                </div>
              </dl>
              {p.payment_terms && (
                <p className="mt-6 rounded-lg bg-desk/60 px-4 py-3 text-sm text-graphite-700">
                  <span className="font-semibold text-graphite-900">Payment terms.</span> {p.payment_terms}
                </p>
              )}
            </Section>
          </div>

          {/* Sign-off */}
          <section id="sign" className="scroll-mt-6 border-t border-line bg-[#fbfcfd] px-7 py-10 sm:px-12 print:bg-white">
            {approved ? (
              <div className="relative">
                <p className="text-sm text-graphite-500">Signed for {p.client_name} by</p>
                <p className="mt-1 font-sign animate-sign text-[34px] leading-[1.7] text-ink-700 sm:text-[40px]">{p.signed_by}</p>
                <div className="h-px max-w-sm bg-graphite-400" />
                <p className="mt-2 text-sm text-graphite-700">{dateTime(p.signed_at!)} IST</p>
                <span className="animate-stamp absolute right-0 top-2 rounded-lg border-[3px] border-stamp-600 px-3 py-1.5 text-lg font-extrabold tracking-wide text-stamp-600 opacity-90 sm:right-4">
                  Approved
                </span>
                <p className="mt-6 border-t border-line-soft pt-4 text-xs leading-relaxed text-graphite-500">
                  Signature record: version {p.version}, total {t.total_formatted}, IP {p.signed_ip ?? "not recorded"}, reference{" "}
                  {p.id.slice(0, 8).toUpperCase()}. This proposal is locked and can no longer be edited.
                </p>
              </div>
            ) : p.status === "Changes Requested" && open ? (
              <div>
                <h2 className="text-xl font-bold">Thanks, {open.author.split(" ")[0]}. Your changes were sent.</h2>
                <blockquote className="mt-4 border-l-2 border-ochre-600 pl-4 text-[15px] leading-relaxed text-graphite-700">{open.message}</blockquote>
                <p className="mt-4 text-sm text-graphite-500">
                  {p.sender_name} will send a revised version to this same link. You can sign it once it&apos;s updated.
                </p>
              </div>
            ) : expired ? (
              <div>
                <h2 className="text-xl font-bold">This proposal has expired</h2>
                <p className="mt-2 text-sm text-graphite-500">
                  It was valid until {date(p.valid_until!)}. Ask {p.sender_name} for an updated version.
                </p>
              </div>
            ) : (
              <ClientActions slug={p.slug} clientName={p.client_name} total={t.total_formatted} disabled={isPreview} />
            )}
          </section>
        </article>

        <a href="/" className="mx-auto mt-8 flex w-fit items-center gap-2 text-xs text-graphite-500 hover:text-graphite-900 print:hidden">
          <Logo size={16} /> Sent with SignOff
        </a>
      </div>

      {canAct && !isPreview && <MobileSignBar total={t.total_formatted} />}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-3 text-lg font-bold tracking-[-0.01em] text-graphite-900">{title}</h2>
      {children}
    </section>
  );
}
