import { AREA_EN, CATEGORY_EN, type Env } from "../config";
import {
  accountPage,
  forgotPage,
  linkPage,
  loginPage,
  registerPage,
  resetInvalidPage,
  resetPage,
} from "../web/authPages";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./crypto";
import {
  LINK_TOKEN_MINUTES,
  RESET_TOKEN_MINUTES,
  SESSION_DAYS,
  clearLoginFailures,
  consumeToken,
  createSession,
  createUser,
  findUserByName,
  issueToken,
  peekToken,
  prefsOf,
  recordLoginFailure,
  savePrefs,
  setPassword,
} from "./db";
import { clearedCookie, currentUser, endSession, sameOrigin, sessionCookie } from "./session";
import { normalizeUsername, passwordError, usernameError } from "./validate";

const LOGIN_FAILED = "The username or password is not correct.";

function page(body: string, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      ...extra,
    },
  });
}

function redirect(to: string, extra: Record<string, string> = {}): Response {
  return new Response(null, { status: 303, headers: { location: to, ...extra } });
}

const field = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

async function register(req: Request, env: Env): Promise<Response> {
  const form = await req.formData();
  const username = normalizeUsername(field(form, "username"));
  const password = field(form, "password");
  const error = usernameError(username) ??
    passwordError(password, field(form, "confirm"));
  if (error) return page(registerPage(error, username), 400);
  if (!env.TELEGRAM_BOT_USERNAME) {
    return page(registerPage("Registration is not set up on this server."), 503);
  }

  const now = new Date();
  const userId = await createUser(env.DB, username, await hashPassword(password), now);
  if (userId === null) return page(registerPage("This username is taken.", username), 409);

  const token = await issueToken(env.DB, userId, "link", LINK_TOKEN_MINUTES, now);
  const deepLink = `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=link_${token}`;
  return page(linkPage(username, deepLink, LINK_TOKEN_MINUTES));
}

async function login(req: Request, url: URL, env: Env): Promise<Response> {
  const form = await req.formData();
  const username = normalizeUsername(field(form, "username"));
  const password = field(form, "password");
  const now = new Date();
  const user = await findUserByName(env.DB, username);

  if (!user) {
    await verifyPassword(password, DUMMY_HASH);
    return page(loginPage(LOGIN_FAILED, null, username), 401);
  }
  if (user.locked_until && user.locked_until > now.toISOString()) {
    const error = "Too many failed attempts. Try again in 15 minutes, or reset your password.";
    return page(loginPage(error, null, username), 429);
  }
  if (!(await verifyPassword(password, user.password_hash))) {
    await recordLoginFailure(env.DB, user, now);
    return page(loginPage(LOGIN_FAILED, null, username), 401);
  }
  if (!user.verified_at) {
    const error = "Confirm this account with Telegram first. Register again to get a new link.";
    return page(loginPage(error, null, username), 403);
  }

  await clearLoginFailures(env.DB, user.id);
  const token = await createSession(env.DB, user.id, now);
  return redirect("/account", { "set-cookie": sessionCookie(url, token, SESSION_DAYS) });
}

async function resetSubmit(req: Request, env: Env): Promise<Response> {
  const form = await req.formData();
  const token = field(form, "token");
  const password = field(form, "password");
  const error = passwordError(password, field(form, "confirm"));
  if (error) return page(resetPage(token, error), 400);

  const userId = await consumeToken(env.DB, token, "reset", new Date());
  if (userId === null) return page(resetInvalidPage(), 400);
  await setPassword(env.DB, userId, await hashPassword(password));
  return redirect("/login?reset=1");
}

async function account(req: Request, env: Env): Promise<Response> {
  const user = await currentUser(req, env.DB);
  if (!user) return redirect("/login");
  const viewer = { username: user.username };
  const linked = user.telegram_chat_id !== null;

  if (req.method !== "POST") return page(accountPage(viewer, linked, prefsOf(user)));

  const form = await req.formData();
  const pick = (name: string, allowed: Record<string, string>) =>
    form.getAll(name).filter((v): v is string => typeof v === "string" && v in allowed);
  const prefs = {
    areas: pick("area", AREA_EN),
    categories: pick("category", CATEGORY_EN),
    freeOnly: field(form, "free") === "1",
  };
  await savePrefs(env.DB, user.id, prefs);
  return page(accountPage(viewer, linked, prefs, "Saved."));
}

// Returns null when the path is not an auth route.
export async function handleAuth(req: Request, url: URL, env: Env): Promise<Response | null> {
  const path = url.pathname;
  const isPost = req.method === "POST";
  const authPaths = ["/register", "/login", "/logout", "/forgot", "/reset", "/account"];
  if (!authPaths.includes(path)) return null;
  if (isPost && !sameOrigin(req, url)) return page("<h1>Forbidden</h1>", 403);

  switch (path) {
    case "/register":
      return isPost ? register(req, env) : page(registerPage());
    case "/login": {
      if (isPost) return login(req, url, env);
      const ok = url.searchParams.has("reset") ? "Password changed. Log in again." : null;
      return page(loginPage(null, ok));
    }
    case "/logout":
      if (!isPost) return redirect("/");
      await endSession(req, env.DB);
      return redirect("/", { "set-cookie": clearedCookie(url) });
    case "/forgot":
      return page(forgotPage(env.TELEGRAM_BOT_USERNAME));
    case "/reset": {
      if (isPost) return resetSubmit(req, env);
      const token = url.searchParams.get("token") ?? "";
      const valid = token && (await peekToken(env.DB, token, "reset", new Date())) !== null;
      return valid ? page(resetPage(token)) : page(resetInvalidPage(), 400);
    }
    case "/account":
      return account(req, env);
  }
  return null;
}
