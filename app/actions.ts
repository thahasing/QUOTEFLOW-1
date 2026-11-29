"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  deleteProposal,
  LockedError,
  requestChanges,
  signProposal,
  updateProposal,
  type ProposalPatch,
} from "@/lib/proposals";
import { cookieOptions, currentWorkspace } from "@/lib/session";
import { COOKIE, createWorkspace, DEMO_KEY } from "@/lib/workspaces";

export type ActionResult = { ok: true } | { ok: false; error: string };

/* ---------- workspace ---------- */

export async function createWorkspaceAction(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const ws = await createWorkspace(name || "My business");
  (await cookies()).set(COOKIE, ws.key, cookieOptions);
  redirect("/dashboard?welcome=1");
}

export async function signOutAction() {
  (await cookies()).delete(COOKIE);
  redirect("/");
}

/* ---------- owner actions (require workspace cookie) ---------- */

export async function saveProposalAction(slug: string, patch: ProposalPatch): Promise<ActionResult> {
  const ws = await currentWorkspace();
  if (!ws) return { ok: false, error: "Your session expired. Reopen your dashboard link." };
  if (patch.title !== undefined && !patch.title.trim())
    return { ok: false, error: "Title can't be empty." };
  if (patch.client_name !== undefined && !patch.client_name.trim())
    return { ok: false, error: "Client name can't be empty." };
  if (patch.line_items && patch.line_items.some((i) => !i.description.trim()))
    return { ok: false, error: "Every line item needs a description." };
  try {
    const p = await updateProposal(ws.id, slug, patch, "You");
    if (!p) return { ok: false, error: "Proposal not found." };
    revalidatePath("/dashboard");
    revalidatePath(`/p/${slug}`);
    return { ok: true };
  } catch (e) {
    if (e instanceof LockedError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong while saving." };
  }
}

export async function deleteProposalAction(slug: string): Promise<ActionResult> {
  const ws = await currentWorkspace();
  if (!ws) return { ok: false, error: "Your session expired." };
  if (ws.key === DEMO_KEY) return { ok: false, error: "Deleting is turned off in the shared demo workspace." };
  await deleteProposal(ws.id, slug);
  revalidatePath("/dashboard");
  return { ok: true };
}

/* ---------- client actions (public link) ---------- */

async function clientMeta() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim() || "unknown";
  return { ip, ua: h.get("user-agent") ?? "" };
}

export async function signProposalAction(slug: string, name: string): Promise<ActionResult> {
  const clean = name.trim();
  if (clean.length < 2) return { ok: false, error: "Please type your full name to sign." };
  if (clean.length > 120) return { ok: false, error: "Name is too long." };
  const { ip, ua } = await clientMeta();
  const p = await signProposal(slug, clean, ip, ua);
  if (!p) return { ok: false, error: "This proposal can't be signed right now. Refresh the page." };
  revalidatePath(`/p/${slug}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function requestChangesAction(
  slug: string,
  name: string,
  message: string
): Promise<ActionResult> {
  if (name.trim().length < 2) return { ok: false, error: "Please add your name." };
  if (message.trim().length < 3) return { ok: false, error: "Tell us what you'd like changed." };
  if (message.length > 2000) return { ok: false, error: "Please keep it under 2000 characters." };
  const p = await requestChanges(slug, name, message);
  if (!p) return { ok: false, error: "This proposal can't take changes right now. Refresh the page." };
  revalidatePath(`/p/${slug}`);
  revalidatePath("/dashboard");
  return { ok: true };
}
