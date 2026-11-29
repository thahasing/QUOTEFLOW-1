import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { formatMoney } from "./money";
import {
  createProposal,
  getProposal,
  links,
  listFeedback,
  listProposals,
  listWorkspaceFeedback,
  LockedError,
  totalsOf,
  updateProposal,
  type Proposal,
} from "./proposals";
import type { Workspace } from "./workspaces";

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const errorText = (t: string) => ({ ...text(t), isError: true });

const lineItem = z.object({
  description: z.string().min(1).describe("What the client pays for, e.g. 'Logo design (3 concepts)'"),
  quantity: z.coerce.number().positive().default(1),
  unit_price: z.coerce.number().nonnegative().describe("Price per unit, before tax"),
});

const fmtDate = (d: string) =>
  new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

function summary(ws: Workspace, p: Proposal) {
  const t = totalsOf(p);
  const l = links(ws.key, p.slug);
  return [
    `"${p.title}" for ${p.client_name}`,
    `Status: ${p.status} · Version ${p.version}`,
    `Subtotal ${formatMoney(t.subtotal, p.currency)} + ${p.tax_rate}% tax = Total ${t.total_formatted}`,
    `Review & edit (dashboard): ${l.dashboard_url}`,
    `Client sign-off link: ${l.client_url}`,
  ].join("\n");
}

function registerTools(server: Parameters<Parameters<typeof createMcpHandler>[0]>[0], ws: Workspace) {
  server.tool(
    "create_proposal",
    `Create a client proposal in the user's SignOff workspace ("${ws.name}") from meeting notes, emails or a brief. ` +
      "Write polished, client-ready copy and break the price into clear line items (SignOff calculates tax and totals). " +
      "Returns a dashboard link for the user to review and a public link to send the client for sign-off.",
    {
      client_name: z.string().min(1).describe("Client company or person, e.g. 'Acme Corp'"),
      title: z.string().min(1).describe("Short proposal title, e.g. 'Website Redesign 2027'"),
      overview: z.string().describe("2–4 sentences: the client's problem and the proposed solution"),
      deliverables: z.string().describe("Markdown bullet list, one '- item' per line"),
      timeline: z.string().describe("Timeline / milestones, e.g. '3 weeks: design wk 1, build wk 2–3'"),
      line_items: z.array(lineItem).min(1).describe("Priced line items, before tax"),
      currency: z.string().length(3).default("INR").describe("ISO currency code, default INR"),
      tax_rate: z.coerce.number().min(0).max(100).default(18).describe("Tax % added on top (18 = GST in India; 0 if none)"),
      payment_terms: z.string().default("").describe("e.g. '50% upfront, 50% on delivery'"),
      valid_days: z.coerce.number().int().min(1).max(365).default(14).describe("Days the quote stays valid"),
    },
    async (args) => {
      const p = await createProposal(ws.id, args, "Claude");
      return text(`Proposal created.\n${summary(ws, p)}`);
    }
  );

  server.tool(
    "list_proposals",
    "List proposals in the user's SignOff workspace with status, total, client views and open change requests.",
    { status: z.enum(["Pending", "Changes Requested", "Approved", "All"]).optional() },
    async ({ status }) => {
      let rows = await listProposals(ws.id, 50);
      if (status && status !== "All") rows = rows.filter((r) => r.status === status);
      if (!rows.length) return text("No proposals found.");
      return text(
        rows
          .map((p) => {
            const extra = [
              `${p.view_count} client view${p.view_count === 1 ? "" : "s"}`,
              p.open_feedback ? `${p.open_feedback} open change request` : "",
              p.signed_by ? `signed by ${p.signed_by} on ${fmtDate(p.signed_at!)}` : "",
            ]
              .filter(Boolean)
              .join(" · ");
            return `• [${p.status}] ${p.title} — ${p.client_name} — ${totalsOf(p).total_formatted} (v${p.version})\n  ${extra}\n  slug: ${p.slug}`;
          })
          .join("\n")
      );
    }
  );

  server.tool(
    "get_proposal",
    "Get the full content of one proposal, including line items and all client feedback.",
    { slug: z.string().min(1) },
    async ({ slug }) => {
      const p = await getProposal(ws.id, slug);
      if (!p) return errorText(`No proposal found with slug "${slug}".`);
      const fb = await listFeedback(p.id);
      return text(
        JSON.stringify(
          {
            ...p,
            totals: totalsOf(p),
            feedback: fb.map((f) => ({
              from: f.author,
              message: f.message,
              on_version: f.version,
              resolved: f.resolved,
              at: f.created_at,
            })),
            ...links(ws.key, p.slug),
          },
          null,
          2
        )
      );
    }
  );

  server.tool(
    "list_client_feedback",
    "Show open change requests clients left on their proposal links. Use this when the user asks what clients said, " +
      "then revise with update_proposal (which resolves the request and sends the client the new version).",
    {},
    async () => {
      const rows = await listWorkspaceFeedback(ws.id, true);
      if (!rows.length) return text("No open change requests. 🎉");
      return text(
        rows
          .map(
            (f) =>
              `• ${f.client_name} — "${f.title}" (slug: ${f.slug})\n  ${f.author} on v${f.version}, ${fmtDate(f.created_at)}:\n  "${f.message}"`
          )
          .join("\n")
      );
    }
  );

  server.tool(
    "update_proposal",
    "Revise a proposal that isn't signed yet. Pass only the fields that change. Passing line_items replaces all items. " +
      "If the client requested changes, this publishes the revised version and marks their request resolved. " +
      "Signed (Approved) proposals are locked.",
    {
      slug: z.string().min(1).describe("From create_proposal, list_proposals or list_client_feedback"),
      client_name: z.string().optional(),
      title: z.string().optional(),
      overview: z.string().optional(),
      deliverables: z.string().optional(),
      timeline: z.string().optional(),
      line_items: z.array(lineItem).min(1).optional(),
      currency: z.string().length(3).optional(),
      tax_rate: z.coerce.number().min(0).max(100).optional(),
      payment_terms: z.string().optional(),
    },
    async ({ slug, ...patch }) => {
      try {
        const p = await updateProposal(ws.id, slug, patch, "Claude");
        if (!p) return errorText(`No proposal found with slug "${slug}".`);
        return text(`Updated.\n${summary(ws, p)}`);
      } catch (e) {
        if (e instanceof LockedError) return errorText(e.message);
        throw e;
      }
    }
  );
}

/** Builds a stateless MCP request handler bound to one workspace. */
export function mcpHandlerFor(ws: Workspace, basePath: string) {
  return createMcpHandler(
    (server) => registerTools(server, ws),
    { serverInfo: { name: "signoff", version: "2.0.0" } },
    { basePath, maxDuration: 60, verboseLogs: false }
  );
}
