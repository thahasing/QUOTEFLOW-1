import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let _sql: NeonQueryFunction<false, false> | null = null;
let _schemaReady: Promise<void> | null = null;

function client() {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    _sql = neon(url);
  }
  return _sql;
}

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS workspaces (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key         TEXT UNIQUE NOT NULL,
    name        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS proposals (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id       UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    slug               TEXT UNIQUE NOT NULL,
    client_name        TEXT NOT NULL,
    title              TEXT NOT NULL,
    overview           TEXT NOT NULL DEFAULT '',
    deliverables       TEXT NOT NULL DEFAULT '',
    timeline           TEXT NOT NULL DEFAULT '',
    line_items         JSONB NOT NULL DEFAULT '[]'::jsonb,
    currency           TEXT NOT NULL DEFAULT 'INR',
    tax_rate           DOUBLE PRECISION NOT NULL DEFAULT 18,
    payment_terms      TEXT NOT NULL DEFAULT '',
    valid_until        TIMESTAMPTZ,
    status             TEXT NOT NULL DEFAULT 'Pending'
                       CHECK (status IN ('Pending','Changes Requested','Approved')),
    version            INTEGER NOT NULL DEFAULT 1,
    signed_by          TEXT,
    signed_at          TIMESTAMPTZ,
    signed_ip          TEXT,
    signed_user_agent  TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS proposals_ws_idx ON proposals (workspace_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS feedback (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id  UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
    author       TEXT NOT NULL,
    message      TEXT NOT NULL,
    version      INTEGER NOT NULL,
    resolved     BOOLEAN NOT NULL DEFAULT false,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS feedback_proposal_idx ON feedback (proposal_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS activity (
    id           BIGSERIAL PRIMARY KEY,
    proposal_id  UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
    type         TEXT NOT NULL,
    actor        TEXT NOT NULL DEFAULT '',
    detail       TEXT NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS activity_proposal_idx ON activity (proposal_id, created_at DESC)`,
];

/** Creates tables on first use so a fresh deploy needs zero manual SQL. */
async function ensureSchema() {
  if (!_schemaReady) {
    const sql = client();
    _schemaReady = (async () => {
      for (const stmt of SCHEMA) await sql.query(stmt);
    })().catch((e) => {
      _schemaReady = null;
      throw e;
    });
  }
  return _schemaReady;
}

export async function query<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureSchema();
  return (await client().query(text, params)) as T[];
}
