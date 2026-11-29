// Personal workspace MCP endpoint: /api/w/<key>/mcp
import { mcpHandlerFor } from "@/lib/mcp";
import { getWorkspaceByKey } from "@/lib/workspaces";

export const runtime = "nodejs";
export const maxDuration = 60;

async function handle(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  const ws = await getWorkspaceByKey(key);
  if (!ws) {
    return Response.json(
      { error: "Unknown SignOff workspace. Copy the MCP URL from your dashboard." },
      { status: 404 }
    );
  }
  return mcpHandlerFor(ws, `/api/w/${key}`)(req);
}

export { handle as GET, handle as POST, handle as DELETE };
