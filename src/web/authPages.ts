import { AREA_EN, CATEGORY_EN } from "../config";
import type { Prefs } from "../auth/db";
import { PASSWORD_MIN } from "../auth/validate";
import { escapeHtml as e } from "../util/html";
import { page, type Viewer } from "./render";

const msg = (error?: string | null, ok?: string | null) =>
  (error ? `<p class="error">${e(error)}</p>` : "") + (ok ? `<p class="ok">${e(ok)}</p>` : "");

const passwordFields = (label: string) => `
<label>${e(label)} <small class="muted">(at least ${PASSWORD_MIN} characters)</small>
<input type="password" name="password" autocomplete="new-password" required
  minlength="${PASSWORD_MIN}" maxlength="128"></label>
<label>Type it again <input type="password" name="confirm" autocomplete="new-password"
  required></label>`;

export function registerPage(error?: string, username = ""): string {
  return page(
    "Register",
    `<h1>Register</h1>
<p>You need Telegram. The bot confirms your account, sends event alerts, and resets your
password.</p>
${msg(error)}
<form method="post" action="/register" class="stack">
<label>Username <input type="text" name="username" value="${e(username)}"
  autocomplete="username" required pattern="[A-Za-z0-9_]{3,32}"></label>
${passwordFields("Password")}
<button>Register</button>
</form>
<p>Do you have an account? <a href="/login">Log in</a>.</p>`,
  );
}

export function linkPage(username: string, deepLink: string, minutes: number): string {
  return page(
    "Confirm with Telegram",
    `<h1>One more step</h1>
<p>Account <b>${e(username)}</b> is created. Confirm it with Telegram within ${minutes} minutes.</p>
<ol>
<li>Open <a href="${e(deepLink)}" target="_blank" rel="noopener">${e(deepLink)}</a>.</li>
<li>In Telegram, push <b>Start</b>.</li>
<li>When the bot says "linked", <a href="/login">log in</a>.</li>
</ol>
<p class="muted">If the link expires, register again with the same username.</p>`,
  );
}

export function loginPage(error?: string | null, ok?: string | null, username = ""): string {
  return page(
    "Log in",
    `<h1>Log in</h1>
${msg(error, ok)}
<form method="post" action="/login" class="stack">
<label>Username <input type="text" name="username" value="${e(username)}"
  autocomplete="username" required></label>
<label>Password <input type="password" name="password" autocomplete="current-password"
  required></label>
<button>Log in</button>
</form>
<p><a href="/forgot">Forgot your password?</a> · <a href="/register">Register</a></p>`,
  );
}

export function forgotPage(botUsername: string | undefined): string {
  const bot = botUsername
    ? `<a href="https://t.me/${e(botUsername)}" target="_blank" rel="noopener">@${e(botUsername)}</a>`
    : "the bot";
  return page(
    "Forgot password",
    `<h1>Reset your password</h1>
<ol>
<li>In Telegram, open ${bot}. Use the Telegram account that is linked to your account.</li>
<li>Send <code>/reset</code>.</li>
<li>Open the link that the bot sends. The link works one time, for 15 minutes.</li>
</ol>`,
  );
}

export function resetPage(token: string, error?: string): string {
  return page(
    "New password",
    `<h1>Set a new password</h1>
${msg(error)}
<form method="post" action="/reset" class="stack">
<input type="hidden" name="token" value="${e(token)}">
${passwordFields("New password")}
<button>Save password</button>
</form>`,
  );
}

export function resetInvalidPage(): string {
  return page(
    "Link expired",
    `<h1>This link does not work</h1>
<p>The link is used or expired. Send <code>/reset</code> to the bot again.</p>`,
  );
}

function checkboxes(name: string, map: Record<string, string>, selected: string[]): string {
  return Object.entries(map)
    .map(([ja, en]) => {
      const checked = selected.includes(ja) ? " checked" : "";
      return `<label><input type="checkbox" name="${name}" value="${e(ja)}"${checked}>
${e(en)} <span class="muted">${e(ja)}</span></label>`;
    })
    .join("\n");
}

export function accountPage(
  viewer: Viewer,
  telegramLinked: boolean,
  prefs: Prefs,
  ok?: string,
): string {
  return page(
    "Account",
    `<h1>Account: ${e(viewer.username)}</h1>
${msg(null, ok)}
<p>Telegram: ${telegramLinked ? "linked ✅" : "not linked"}</p>
<h2>Telegram alerts</h2>
<p class="muted">Choose what the bot sends you. No choice in a group means all.</p>
<form method="post" action="/account" class="stack" style="max-width:none">
<fieldset><legend>Areas</legend>${checkboxes("area", AREA_EN, prefs.areas)}</fieldset>
<fieldset><legend>Categories</legend>
${checkboxes("category", CATEGORY_EN, prefs.categories)}</fieldset>
<label><input type="checkbox" name="free" value="1"${prefs.freeOnly ? " checked" : ""}>
Free events only</label>
<button>Save</button>
</form>
<p class="muted">To change your password, log out and use "Forgot your password?".</p>`,
    viewer,
  );
}
