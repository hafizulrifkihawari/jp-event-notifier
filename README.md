# Kyoto event notifier

A Cloudflare Worker that collects Kyoto events, translates them to English, and sends new events to Telegram and Discord. It also serves a small website with accounts. It runs on Cloudflare's free plan.

**Live site:** [kyoto-event-notifier.psi-pocket.workers.dev](https://kyoto-event-notifier.psi-pocket.workers.dev) (the *Kyoto Gazette*)

> **Kyoto only.** At this time, the tool supports only Kyoto. The source is the official Kyoto City tourism site ([ja.kyoto.travel](https://ja.kyoto.travel/event/) and [kyoto.travel](https://kyoto.travel/en/events/)). Other cities need their own scraper in `src/scrape/`.

## What it does

- Every day at 06:00 JST, it reads the event list on `ja.kyoto.travel` for the next 30 days. It also reads the official English titles from the `kyoto.travel` API.
- Every hour, it translates up to 120 missing titles to English (40 for each AI call, with a larger model). Then it fetches up to 15 event detail pages, translates the details, and writes a short English summary.
- Every day at 08:00 JST, it sends the new events to Telegram and Discord. Telegram gets each event as its own message: a photo with a caption, or text if the event has no photo. Discord gets one card (embed) with a thumbnail for each event. One run sends at most approximately 35 Telegram messages in total, shared by all chats, to stay inside the free-plan limit. With one chat, that is 33 events. The other new events wait for the next run.
- On Monday, it also sends "Starting this week" and "Last chance" digests.
- The website has these pages:
  - `/` shows events on now and events starting in the next 14 days in one list, as the pages of a newspaper. A tag on each event tells whether it is on now or when it opens. You can filter by text, area, category, and free events.
  - `/event/<id>` shows a large image, and the English and Japanese text side by side.
  - `/api/events.json` returns the same data as JSON.
- Users can register on the website. The Telegram bot confirms each account and resets passwords (see [Accounts](#accounts)).

Machine-translated text has the label "(MT)". The Japanese original always shows next to it, because rare names can be translated incorrectly.

The tool stores facts only: dates, venue, price, and links. It does not store the source descriptions. Images are not copied: pages and messages link to the image on `ja.kyoto.travel`, with credit. The source site does not permit reproduction of its content, so use the tool for personal use only. To hide all images, set `SHOW_IMAGES = "false"` in `wrangler.toml` and deploy.

## Free-plan limits

| Limit | How the tool stays inside it |
|---|---|
| 50 subrequests per run | 15 events per batch. Each event uses 1 fetch and 1 AI call. Each Telegram message is 1 subrequest, so a notification run sends at most approximately 35. |
| 10,000 Workers AI neurons per day | Only new or changed events are translated. Details use a small model (approximately 15–20 neurons for each event). Titles use a larger model, 40 for each call (approximately 300 neurons for each call, or approximately 2,600 for all 325 titles one time). |
| D1: 5 GB, 5M row reads per day | Approximately 400 rows. |

The first backfill of approximately 325 events takes approximately 1 day at 15 events per hour.

## Set up

1. Install the tools: `npm install`.
2. Log in to Cloudflare: `npx wrangler login`.
3. Create the database: `npx wrangler d1 create kyoto-events`. Copy the `database_id` into `wrangler.toml`.
4. Create the tables: `npm run db:migrate:remote`. Run this again after you pull a new migration from `migrations/`.
5. Create a Telegram bot with @BotFather. Keep the token.
6. In `wrangler.toml`, set `TELEGRAM_BOT_USERNAME` to the bot's username (without "@").
7. Create a Discord webhook. Go to Channel settings → Integrations → Webhooks.
8. Set the secrets. Each command asks for the value:
   ```sh
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET   # any long random string
   npx wrangler secret put DISCORD_WEBHOOK_URL
   npx wrangler secret put ADMIN_TOKEN               # any long random string
   ```
9. Deploy: `npm run deploy`. Keep the `*.workers.dev` URL that the command prints.
10. Connect the Telegram webhook. The Worker calls Telegram itself, so the bot token does not leave Cloudflare. The reply shows the bot's username:
   ```sh
   curl -X POST -H "Authorization: Bearer <ADMIN_TOKEN>" \
     "https://<your-worker>.workers.dev/admin/run?task=webhook"
   ```
11. Send `/start` to the bot. Each friend who wants messages also sends `/start`.

## Accounts

An account is optional. The bot sends alerts to anyone who sends `/start`. With an account, you can choose which areas and categories the bot sends to you.

**Register**
1. Open `/register`. Enter a username and a password (at least 10 characters).
2. Open the `t.me` link on the next page, and push **Start** in Telegram.
3. The bot replies "Linked". Your account is now active, and your chat gets alerts.
4. Log in at `/login`. Choose your alert filters at `/account`.

The registration link works for 30 minutes. You cannot log in before Telegram confirms the account.

**Reset a password**
1. In a private chat with the bot, send `/reset`.
2. The bot sends a link. The link works one time, for 15 minutes.
3. Open the link and set a new password. This ends all sessions of that account.

**Security notes**
- Passwords are hashed with PBKDF2-SHA256 (100,000 iterations, random salt).
- Sessions, link tokens and reset tokens are random. The database keeps only their SHA-256 hashes.
- The session cookie is `HttpOnly`, `Secure` and `SameSite=Lax`. Every form POST must come from the same origin.
- After 5 wrong passwords, the account locks for 15 minutes. A password reset clears the lock.
- The bot accepts account commands only in private chats. The webhook checks Telegram's secret token.
- Cloudflare's free plan allows 10 ms of CPU for each request. A login or a registration can use more than that for the password hash. If Cloudflare stops these requests, lower `PBKDF2_ITERATIONS` in `src/auth/crypto.ts`. Each hash stores its own iteration count, so old passwords still work.

## Telegram commands

- `/start`: subscribe.
- `/stop`: unsubscribe. Your account stays linked, so `/reset` still works.
- `/now`: show events that are on today.
- `/week`: show events that start in the next 7 days.
- `/reset`: get a link to set a new website password.

## Run a task manually

To run a task now (for example, to backfill faster), use the admin endpoint. The task can be `sync`, `batch`, `titles`, `notify`, `digest` or `webhook`.

```sh
curl -X POST -H "Authorization: Bearer <ADMIN_TOKEN>" \
  "https://<your-worker>.workers.dev/admin/run?task=batch"
```

## Develop

- `npm test` runs the unit tests. The pages in `test/fixtures/` are made-up data that copies only the HTML structure of the source site.
- `npm run typecheck` checks the types.
- `npm run db:migrate:local`, then `npm run dev`. To run the daily sync locally, open `http://localhost:8787/__scheduled?cron=0+21+*+*+*`.

Workers AI always runs remotely. You must log in to Cloudflare before local translation works.

## When the source site changes

If the list sync finds 0 events, the Worker sends an alert to Discord. Update the made-up pages in `test/fixtures/` to match the new HTML structure. Then update the parser in `src/scrape/` until `npm test` passes. Do not commit copies of the real pages. The source site does not permit reproduction of its content.
