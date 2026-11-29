import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions } from "@/lib/session";
import { COOKIE, DEMO_KEY, ensureDemoWorkspace } from "@/lib/workspaces";

export async function GET(req: NextRequest) {
  // Never switch workspaces on a background prefetch, only on a real click.
  if (req.headers.get("next-router-prefetch") || req.headers.get("purpose") === "prefetch" || req.headers.get("sec-purpose")?.includes("prefetch")) {
    return new NextResponse(null, { status: 204 });
  }
  await ensureDemoWorkspace();
  const res = NextResponse.redirect(new URL("/dashboard", req.url));
  res.cookies.set(COOKIE, DEMO_KEY, cookieOptions);
  return res;
}
