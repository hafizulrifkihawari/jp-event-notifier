import { deleteSession, userForSession, type User } from "./db";

const COOKIE = "session";

export function readSessionToken(req: Request): string | null {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) return rest.join("=") || null;
  }
  return null;
}

export async function currentUser(req: Request, db: D1Database): Promise<User | null> {
  const token = readSessionToken(req);
  if (!token) return null;
  return userForSession(db, token, new Date());
}

// Secure is left out on plain-http localhost so that local testing works.
function cookieFlags(url: URL): string {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function sessionCookie(url: URL, token: string, days: number): string {
  return `${COOKIE}=${token}; Max-Age=${days * 86400}; ${cookieFlags(url)}`;
}

export function clearedCookie(url: URL): string {
  return `${COOKIE}=; Max-Age=0; ${cookieFlags(url)}`;
}

export async function endSession(req: Request, db: D1Database): Promise<void> {
  const token = readSessionToken(req);
  if (token) await deleteSession(db, token);
}

// Blocks cross-site form posts (CSRF). Browsers send Origin on every POST.
export function sameOrigin(req: Request, url: URL): boolean {
  return req.headers.get("origin") === url.origin;
}
