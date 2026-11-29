// Magic dashboard link: /w/<key>?p=<slug> → sets the workspace cookie and opens the dashboard.
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions } from "@/lib/session";
import { COOKIE, getWorkspaceByKey } from "@/lib/workspaces";

export async function GET(req: NextRequest, ctx: { params: Promise<{ key: string }> }) {
  // Never switch workspaces on a background prefetch, only on a real click.
  if (req.headers.get("next-router-prefetch") || req.headers.get("purpose") === "prefetch" || req.headers.get("sec-purpose")?.includes("prefetch")) {
    return new NextResponse(null, { status: 204 });
  }
  const { key } = await ctx.params;
  const ws = await getWorkspaceByKey(key);
  if (!ws) return NextResponse.redirect(new URL("/?error=workspace", req.url));
  const p = req.nextUrl.searchParams.get("p");
  const res = NextResponse.redirect(new URL(p ? `/dashboard?p=${encodeURIComponent(p)}` : "/dashboard", req.url));
  res.cookies.set(COOKIE, ws.key, cookieOptions);
  return res;
}
