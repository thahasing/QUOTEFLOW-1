import { cookies } from "next/headers";
import { COOKIE, getWorkspaceByKey } from "./workspaces";

export async function currentWorkspace() {
  const jar = await cookies();
  const key = jar.get(COOKIE)?.value;
  return getWorkspaceByKey(key);
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};
