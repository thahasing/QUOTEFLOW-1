import { query } from "./db";
import { computeTotals, formatMoney, type LineItem } from "./money";

export type { LineItem };
export type Status = "Pending" | "Changes Requested" | "Approved";

export type Proposal = {
  id: string;
  workspace_id: string;
  slug: string;
  client_name: string;
  title: string;
  overview: string;
  deliverables: string;
  timeline: string;
  line_items: LineItem[];
  currency: string;
  tax_rate: number;
  payment_terms: string;
  valid_until: string | null;
  status: Status;
  version: number;
  signed_by: string | null;
  signed_at: string | null;
  signed_ip: string | null;
  signed_user_agent: string | null;
  created_at: string;
  updated_at: string;
};

export type ProposalWithStats = Proposal & {
  view_count: number;
  last_viewed_at: string | null;
  open_feedback: number;
};

export type Feedback = {
  id: string;
  proposal_id: string;
  author: string;
  message: string;
  version: number;
  resolved: boolean;
  created_at: string;
};

export type Activity = {
  id: string;
  proposal_id: string;
  type: "created" | "edited" | "viewed" | "changes_requested" | "approved";
  actor: string;
  detail: string;
  created_at: string;
};

export type ProposalInput = {
  client_name: string;
  title: string;
  overview: string;
  deliverables: string;
  timeline: string;
  line_items: LineItem[];
  currency: string;
  tax_rate: number;
  payment_terms: string;
  valid_days?: number;
};

export type ProposalPatch = Partial<Omit<ProposalInput, "valid_days">>;

export class LockedError extends Error {
  constructor() {
    super("This proposal has already been approved and signed, so it can no longer be edited.");
  }
}

/* ---------- helpers ---------- */

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

function cleanItems(items: unknown): LineItem[] {
  const arr = typeof items === "string" ? JSON.parse(items) : items;
  if (!Array.isArray(arr)) return [];
  return arr
    .map((i) => ({
      description: String(i?.description ?? "").trim(),
      quantity: Number(i?.quantity ?? 1) || 0,
      unit_price: Number(i?.unit_price ?? 0) || 0,
    }))
    .filter((i) => i.description || i.unit_price);
}

function norm<T extends Record<string, unknown>>(r: T): T {
  const out: Record<string, unknown> = { ...r };
  for (const k of ["created_at", "updated_at", "signed_at", "valid_until", "last_viewed_at"])
    if (k in out) out[k] = iso(out[k]);
  if ("line_items" in out) out.line_items = cleanItems(out.line_items);
  for (const k of ["tax_rate", "version", "view_count", "open_feedback"])
    if (k in out && out[k] != null) out[k] = Number(out[k]);
  return out as T;
}

function slugify(text: string) {
  const base = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  const rand = Math.random().toString(36).slice(2, 6);
  return `${base || "proposal"}-${rand}`;
}

export function baseUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL)
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function links(workspaceKey: string, slug: string) {
  const b = baseUrl();
  return { dashboard_url: `${b}/w/${workspaceKey}?p=${slug}`, client_url: `${b}/p/${slug}` };
}

export function totalsOf(p: Pick<Proposal, "line_items" | "tax_rate" | "currency">) {
  const t = computeTotals(p.line_items, p.tax_rate);
  return { ...t, total_formatted: formatMoney(t.total, p.currency) };
}

async function log(proposalId: string, type: Activity["type"], actor = "", detail = "") {
  await query(`INSERT INTO activity (proposal_id, type, actor, detail) VALUES ($1,$2,$3,$4)`, [
    proposalId,
    type,
    actor,
    detail,
  ]);
}

/* ---------- reads ---------- */

const STATS = `
  (SELECT count(*) FROM activity a WHERE a.proposal_id = p.id AND a.type = 'viewed') AS view_count,
  (SELECT max(created_at) FROM activity a WHERE a.proposal_id = p.id AND a.type = 'viewed') AS last_viewed_at,
  (SELECT count(*) FROM feedback f WHERE f.proposal_id = p.id AND NOT f.resolved) AS open_feedback`;

export async function listProposals(workspaceId: string, limit = 100) {
  const rows = await query<ProposalWithStats>(
    `SELECT p.*, ${STATS} FROM proposals p WHERE p.workspace_id = $1
     ORDER BY p.created_at DESC LIMIT $2`,
    [workspaceId, limit]
  );
  return rows.map(norm);
}

export async function getProposal(workspaceId: string, slug: string) {
  const rows = await query<ProposalWithStats>(
    `SELECT p.*, ${STATS} FROM proposals p WHERE p.workspace_id = $1 AND p.slug = $2`,
    [workspaceId, slug]
  );
  return rows[0] ? norm(rows[0]) : null;
}

/** Public lookup for the client page (no workspace). */
export async function getPublicProposal(slug: string) {
  const rows = await query<Proposal & { sender_name: string }>(
    `SELECT p.*, w.name AS sender_name FROM proposals p JOIN workspaces w ON w.id = p.workspace_id WHERE p.slug = $1`,
    [slug]
  );
  return rows[0] ? norm(rows[0]) : null;
}

export async function listFeedback(proposalId: string) {
  const rows = await query<Feedback>(
    `SELECT * FROM feedback WHERE proposal_id = $1 ORDER BY created_at DESC`,
    [proposalId]
  );
  return rows.map(norm);
}

export async function listWorkspaceFeedback(workspaceId: string, openOnly = false) {
  const rows = await query<Feedback & { slug: string; title: string; client_name: string }>(
    `SELECT f.*, p.slug, p.title, p.client_name FROM feedback f
     JOIN proposals p ON p.id = f.proposal_id
     WHERE p.workspace_id = $1 ${openOnly ? "AND NOT f.resolved" : ""}
     ORDER BY f.created_at DESC LIMIT 300`,
    [workspaceId]
  );
  return rows.map(norm);
}

export async function listWorkspaceActivity(workspaceId: string) {
  const rows = await query<Activity>(
    `SELECT a.* FROM activity a JOIN proposals p ON p.id = a.proposal_id
     WHERE p.workspace_id = $1 ORDER BY a.created_at DESC LIMIT 500`,
    [workspaceId]
  );
  return rows.map(norm);
}

/* ---------- writes ---------- */

export async function createProposal(workspaceId: string, input: ProposalInput, actor: string) {
  // Idempotency: if the same proposal was just created (a retried or double-sent tool call),
  // return that one instead of making a duplicate.
  const recent = await query<Proposal>(
    `SELECT * FROM proposals WHERE workspace_id = $1 AND client_name = $2 AND title = $3
       AND line_items = $4::jsonb AND created_at > now() - interval '2 minutes'
     ORDER BY created_at DESC LIMIT 1`,
    [workspaceId, input.client_name.trim(), input.title.trim(), JSON.stringify(cleanItems(input.line_items))]
  );
  if (recent[0]) return norm(recent[0]);

  const validUntil =
    input.valid_days && input.valid_days > 0
      ? new Date(Date.now() + input.valid_days * 86400000).toISOString()
      : null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const rows = await query<Proposal>(
        `INSERT INTO proposals (workspace_id, slug, client_name, title, overview, deliverables,
           timeline, line_items, currency, tax_rate, payment_terms, valid_until)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12) RETURNING *`,
        [
          workspaceId,
          slugify(`${input.client_name} ${input.title}`),
          input.client_name.trim(),
          input.title.trim(),
          (input.overview ?? "").trim(),
          (input.deliverables ?? "").trim(),
          (input.timeline ?? "").trim(),
          JSON.stringify(cleanItems(input.line_items)),
          (input.currency || "INR").toUpperCase(),
          Number.isFinite(input.tax_rate) ? input.tax_rate : 18,
          (input.payment_terms ?? "").trim(),
          validUntil,
        ]
      );
      await log(rows[0].id, "created", actor);
      return norm(rows[0]);
    } catch (e: unknown) {
      if (!(e instanceof Error) || !/duplicate key/i.test(e.message) || attempt === 2) throw e;
    }
  }
  throw new Error("Could not create proposal");
}

const TEXT_FIELDS = [
  "client_name",
  "title",
  "overview",
  "deliverables",
  "timeline",
  "payment_terms",
] as const;

/**
 * Edits a proposal. Every edit bumps the version. If the client had requested
 * changes, the edit counts as the revision: open feedback is resolved and the
 * proposal goes back to Pending so the client can approve it.
 */
export async function updateProposal(
  workspaceId: string,
  slug: string,
  patch: ProposalPatch,
  actor: string
) {
  const existing = await getProposal(workspaceId, slug);
  if (!existing) return null;
  if (existing.status === "Approved") throw new LockedError();

  const sets: string[] = [];
  const params: unknown[] = [];
  const changed: string[] = [];
  const push = (col: string, val: unknown, cast = "") => {
    params.push(val);
    sets.push(`${col} = $${params.length}${cast}`);
    changed.push(col.replace("_", " "));
  };
  for (const f of TEXT_FIELDS) {
    const v = patch[f];
    if (typeof v === "string" && v.trim() !== existing[f]) push(f, v.trim());
  }
  if (patch.line_items) {
    const items = cleanItems(patch.line_items);
    if (JSON.stringify(items) !== JSON.stringify(existing.line_items))
      push("line_items", JSON.stringify(items), "::jsonb");
  }
  if (typeof patch.currency === "string" && patch.currency.toUpperCase() !== existing.currency)
    push("currency", patch.currency.toUpperCase());
  if (typeof patch.tax_rate === "number" && patch.tax_rate !== existing.tax_rate)
    push("tax_rate", patch.tax_rate);

  if (sets.length === 0) return existing;

  params.push(workspaceId, slug);
  const rows = await query<Proposal>(
    `UPDATE proposals SET ${sets.join(", ")}, version = version + 1, updated_at = now(),
       status = CASE WHEN status = 'Changes Requested' THEN 'Pending' ELSE status END
     WHERE workspace_id = $${params.length - 1} AND slug = $${params.length} AND status <> 'Approved'
     RETURNING *`,
    params
  );
  if (!rows[0]) throw new LockedError();
  if (existing.status === "Changes Requested") {
    await query(`UPDATE feedback SET resolved = true WHERE proposal_id = $1 AND NOT resolved`, [
      existing.id,
    ]);
  }
  await log(rows[0].id, "edited", actor, `v${rows[0].version}: ${changed.join(", ")}`);
  return norm(rows[0]);
}

export async function signProposal(slug: string, name: string, ip: string, ua: string) {
  const rows = await query<Proposal>(
    `UPDATE proposals SET status = 'Approved', signed_by = $1, signed_at = now(),
       signed_ip = $2, signed_user_agent = $3, updated_at = now()
     WHERE slug = $4 AND status = 'Pending' RETURNING *`,
    [name.trim(), ip, ua.slice(0, 300), slug]
  );
  if (!rows[0]) return null;
  await log(rows[0].id, "approved", name.trim(), `v${rows[0].version}`);
  return norm(rows[0]);
}

export async function requestChanges(slug: string, author: string, message: string) {
  const rows = await query<Proposal>(
    `UPDATE proposals SET status = 'Changes Requested', updated_at = now()
     WHERE slug = $1 AND status = 'Pending' RETURNING *`,
    [slug]
  );
  const p = rows[0];
  if (!p) return null;
  await query(
    `INSERT INTO feedback (proposal_id, author, message, version) VALUES ($1,$2,$3,$4)`,
    [p.id, author.trim(), message.trim(), p.version]
  );
  await log(p.id, "changes_requested", author.trim(), message.trim().slice(0, 140));
  return norm(p);
}

/** Records a client view, de-duplicated to one per 10 minutes. */
export async function recordView(proposalId: string) {
  await query(
    `INSERT INTO activity (proposal_id, type, actor)
     SELECT $1, 'viewed', 'Client'
     WHERE NOT EXISTS (
       SELECT 1 FROM activity WHERE proposal_id = $1 AND type = 'viewed'
         AND created_at > now() - interval '10 minutes')`,
    [proposalId]
  );
}

export async function deleteProposal(workspaceId: string, slug: string) {
  await query(`DELETE FROM proposals WHERE workspace_id = $1 AND slug = $2`, [workspaceId, slug]);
}
