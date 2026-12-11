import { describe, expect, it } from "vitest";
import { prefsOf } from "../src/auth/db";
import { DUMMY_HASH, hashPassword, randomToken, sha256, verifyPassword } from "../src/auth/crypto";
import { readSessionToken, sameOrigin, sessionCookie } from "../src/auth/session";
import { normalizeUsername, passwordError, usernameError } from "../src/auth/validate";
import type { EventRow } from "../src/db";
import { matchesPrefs } from "../src/filters";

describe("passwords", () => {
  it("verifies the right password only", async () => {
    const stored = await hashPassword("correct horse battery", 1000);
    expect(stored).toMatch(/^pbkdf2\$sha256\$1000\$/);
    expect(await verifyPassword("correct horse battery", stored)).toBe(true);
    expect(await verifyPassword("wrong password!!", stored)).toBe(false);
  });

  it("uses a new salt each time", async () => {
    const a = await hashPassword("same password", 1000);
    const b = await hashPassword("same password", 1000);
    expect(a).not.toBe(b);
  });

  it("never accepts the dummy hash or a bad format", async () => {
    expect(await verifyPassword("anything at all", DUMMY_HASH)).toBe(false);
    expect(await verifyPassword("x", "plain-text")).toBe(false);
  });
});

describe("tokens", () => {
  it("are URL-safe and fit a Telegram /start parameter", () => {
    const t = randomToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(`link_${t}`.length).toBeLessThanOrEqual(64);
  });

  it("hash the same way each time", async () => {
    expect(await sha256("abc")).toBe(await sha256("abc"));
    expect(await sha256("abc")).not.toBe(await sha256("abd"));
  });
});

describe("validation", () => {
  it("checks usernames", () => {
    expect(normalizeUsername("  Alice_1 ")).toBe("alice_1");
    expect(usernameError("alice_1")).toBeNull();
    expect(usernameError("al")).not.toBeNull();
    expect(usernameError("bad name")).not.toBeNull();
  });

  it("checks passwords", () => {
    expect(passwordError("long enough pw", "long enough pw")).toBeNull();
    expect(passwordError("short", "short")).toMatch(/at least/);
    expect(passwordError("long enough pw", "different pw!")).toMatch(/not the same/);
  });
});

describe("session cookie", () => {
  it("is HttpOnly, SameSite=Lax, and Secure on https", () => {
    const c = sessionCookie(new URL("https://x.dev/"), "tok", 30);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("Secure");
    expect(sessionCookie(new URL("http://localhost/"), "tok", 30)).not.toContain("Secure");
  });

  it("is read back from the Cookie header", () => {
    const req = new Request("https://x.dev/", { headers: { cookie: "a=1; session=tok2" } });
    expect(readSessionToken(req)).toBe("tok2");
  });

  it("rejects a cross-site POST", () => {
    const url = new URL("https://x.dev/login");
    const evil = new Request(url, { method: "POST", headers: { origin: "https://evil.dev" } });
    const good = new Request(url, { method: "POST", headers: { origin: "https://x.dev" } });
    expect(sameOrigin(evil, url)).toBe(false);
    expect(sameOrigin(good, url)).toBe(true);
  });
});

describe("matchesPrefs", () => {
  const row = (areas: string, category: string, free: number) =>
    ({ areas_ja: areas, category_ja: category, is_free: free }) as EventRow;
  const prefs = prefsOf({
    pref_areas: "嵯峨・嵐山",
    pref_categories: "伝統行事",
    pref_free_only: 0,
  });

  it("matches the chosen area and category", () => {
    expect(matchesPrefs(row("嵯峨・嵐山,桂・大原野", "伝統行事", 0), prefs)).toBe(true);
    expect(matchesPrefs(row("祇園・清水寺", "伝統行事", 0), prefs)).toBe(false);
    expect(matchesPrefs(row("嵯峨・嵐山", "特別公開", 0), prefs)).toBe(false);
  });

  it("treats no choice as all, and applies free only", () => {
    const all = prefsOf({ pref_areas: null, pref_categories: null, pref_free_only: 1 });
    expect(matchesPrefs(row("祇園・清水寺", "特別公開", 1), all)).toBe(true);
    expect(matchesPrefs(row("祇園・清水寺", "特別公開", 0), all)).toBe(false);
  });
});
