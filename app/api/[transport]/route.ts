// Public demo MCP endpoint: /api/mcp  → the shared demo workspace.
// Personal workspaces use /api/w/<key>/mcp.
import { mcpHandlerFor } from "@/lib/mcp";
import { ensureDemoWorkspace } from "@/lib/workspaces";

export const runtime = "nodejs";
export const maxDuration = 60;

async function handle(req: Request) {
  const ws = await ensureDemoWorkspace();
  return mcpHandlerFor(ws, "/api")(req);
}

export { handle as GET, handle as POST, handle as DELETE };
