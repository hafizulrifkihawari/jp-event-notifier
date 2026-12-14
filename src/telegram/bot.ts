import { RESET_TOKEN_MINUTES, consumeToken, findUserByChat, issueToken, linkTelegram, peekToken } from "../auth/db";
import { withImages, type Env } from "../config";
import { addTelegramChat, eventsBetween, eventsStarting, removeTelegramChat } from "../db";
import { sendEvents, sendTelegram } from "../notify/telegram";
import { addDays, todayJst } from "../util/date";
import { escapeHtml } from "../util/html";

// A command is one webhook call, so it stays far below the 50 subrequest limit.
const COMMAND_EVENTS = 8;

const HELP = [
  "Kyoto event notifier (Kyoto only for now)",
  "/start – get new events every morning and a digest on Monday",
  "/stop – stop the messages",
  "/now – events on today",
  "/week – events that start in the next 7 days",
  "/reset – get a link to set a new website password",
].join("\n");

interface TelegramUpdate {
  message?: { chat: { id: number; type?: string }; text?: string };
}

async function linkAccount(env: Env, chatId: number, token: string): Promise<string> {
  const now = new Date();
  const userId = await peekToken(env.DB, token, "link", now);
  if (userId === null) {
    return "This link is used or expired. Register again on the website to get a new link.";
  }
  const result = await linkTelegram(env.DB, userId, chatId, now);
  if (result === "chat_in_use") {
    return "This Telegram account is already linked to a different website account.";
  }
  if (result === "already_linked") {
    return "That website account is already linked to a different Telegram account.";
  }
  await consumeToken(env.DB, token, "link", now);
  return `Linked ✅ You can now log in on the website. You will also get event alerts.\n\n${HELP}`;
}

async function resetLink(env: Env, chatId: number, origin: string): Promise<string> {
  const user = await findUserByChat(env.DB, chatId);
  if (!user?.verified_at) {
    return "No website account is linked to this Telegram account.";
  }
  const token = await issueToken(env.DB, user.id, "reset", RESET_TOKEN_MINUTES, new Date());
  const link = `${origin}/reset?token=${token}`;
  return [
    `Reset the password for <b>${escapeHtml(user.username)}</b>:`,
    `<a href="${escapeHtml(link)}">${escapeHtml(link)}</a>`,
    `The link works one time, for ${RESET_TOKEN_MINUTES} minutes.`,
    "If you did not ask for this, ignore this message.",
  ].join("\n");
}

async function handleCommand(env: Env, chatId: number, text: string, origin: string) {
  const [first, ...args] = text.trim().split(/\s+/);
  const command = first.split("@")[0].toLowerCase();
  const reply = (html: string) => sendTelegram(env, chatId, html);
  const today = todayJst();

  switch (command) {
    case "/start": {
      const payload = args[0] ?? "";
      if (payload.startsWith("link_")) {
        return reply(await linkAccount(env, chatId, payload.slice(5)));
      }
      await addTelegramChat(env.DB, chatId, new Date().toISOString());
      return reply(`Subscribed.\n\n${HELP}`);
    }
    case "/stop":
      await removeTelegramChat(env.DB, chatId);
      return reply("Unsubscribed. Send /start to subscribe again.");
    case "/reset":
      return reply(await resetLink(env, chatId, origin));
    case "/now":
    case "/week": {
      const rows = command === "/now"
        ? await eventsBetween(env.DB, today, today)
        : await eventsStarting(env.DB, today, addDays(today, 6));
      const header = command === "/now"
        ? `On now in Kyoto (${rows.length})`
        : `Starting in the next 7 days (${rows.length})`;
      await sendEvents(env, chatId, header, withImages(env, rows), COMMAND_EVENTS, {
        more: `<a href="${escapeHtml(origin)}/">See them all on the website</a>`,
      });
      return;
    }
    default:
      return reply(escapeHtml(HELP));
  }
}

// Telegram retries a webhook that does not return 200, so errors are only logged.
export async function handleTelegram(req: Request, env: Env): Promise<Response> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response("not configured", { status: 404 });
  }
  const secret = req.headers.get("x-telegram-bot-api-secret-token");
  if (secret !== env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response("forbidden", { status: 403 });
  }
  const update = await req.json<TelegramUpdate>();
  const msg = update.message;
  // Account commands work only in a private chat with the bot.
  if (!msg?.text || (msg.chat.type && msg.chat.type !== "private")) {
    return new Response("ok");
  }
  try {
    await handleCommand(env, msg.chat.id, msg.text, new URL(req.url).origin);
  } catch (e) {
    console.error(`telegram chat ${msg.chat.id}: ${(e as Error).message}`);
  }
  return new Response("ok");
}
