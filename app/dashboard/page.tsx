import { redirect } from "next/navigation";
import type { Metadata } from "next";
import Dashboard from "@/components/Dashboard";
import {
  baseUrl,
  listProposals,
  listWorkspaceActivity,
  listWorkspaceFeedback,
} from "@/lib/proposals";
import { currentWorkspace } from "@/lib/session";
import { DEMO_KEY } from "@/lib/workspaces";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard — SignOff" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string; welcome?: string }>;
}) {
  const ws = await currentWorkspace();
  if (!ws) redirect("/");
  const { p, welcome } = await searchParams;
  const [proposals, feedback, activity] = await Promise.all([
    listProposals(ws.id),
    listWorkspaceFeedback(ws.id),
    listWorkspaceActivity(ws.id),
  ]);
  const b = baseUrl();
  const isDemo = ws.key === DEMO_KEY;
  return (
    <Dashboard
      workspaceName={ws.name}
      isDemo={isDemo}
      mcpUrl={isDemo ? `${b}/api/mcp` : `${b}/api/w/${ws.key}/mcp`}
      dashboardLink={`${b}/w/${ws.key}`}
      baseUrl={b}
      proposals={proposals}
      feedback={feedback}
      activity={activity}
      initialSlug={p ?? null}
      welcome={welcome === "1"}
    />
  );
}
