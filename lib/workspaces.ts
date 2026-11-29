import { randomBytes } from "crypto";
import { query } from "./db";
import { seedDemo } from "./seed";

export type Workspace = { id: string; key: string; name: string; created_at: string };

export const DEMO_KEY = "demo";
export const COOKIE = "so_ws";

function newKey() {
  const alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(22);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function createWorkspace(name: string) {
  const rows = await query<Workspace>(
    `INSERT INTO workspaces (key, name) VALUES ($1, $2) RETURNING *`,
    [newKey(), name.trim().slice(0, 80) || "My business"]
  );
  return rows[0];
}

export async function getWorkspaceByKey(key: string | undefined | null) {
  if (!key) return null;
  if (key === DEMO_KEY) return ensureDemoWorkspace();
  const rows = await query<Workspace>(`SELECT * FROM workspaces WHERE key = $1`, [key]);
  return rows[0] ?? null;
}

let demoPromise: Promise<Workspace> | null = null;

/** Shared public demo workspace, seeded with sample proposals the first time. */
export function ensureDemoWorkspace(): Promise<Workspace> {
  if (!demoPromise) {
    demoPromise = (async () => {
      const inserted = await query<Workspace>(
        `INSERT INTO workspaces (key, name) VALUES ($1, 'Pixel & Co. Studio (demo)')
         ON CONFLICT (key) DO NOTHING RETURNING *`,
        [DEMO_KEY]
      );
      if (inserted[0]) {
        await seedDemo(inserted[0].id);
        return inserted[0];
      }
      const rows = await query<Workspace>(`SELECT * FROM workspaces WHERE key = $1`, [DEMO_KEY]);
      return rows[0];
    })().catch((e) => {
      demoPromise = null;
      throw e;
    });
  }
  return demoPromise;
}
