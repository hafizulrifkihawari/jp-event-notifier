export const JA_BASE = "https://ja.kyoto.travel";
export const EN_API = "https://kyoto.travel/wp-json/wp/v2/event";
export const USER_AGENT = "kyoto-event-notifier/0.1 (personal, non-commercial; daily crawl)";
export const LIST_PAGE_SIZE = 100;
export const MAX_LIST_PAGES = 8;
export const MAX_ENRICH_ATTEMPTS = 3;

export interface Env {
  DB: D1Database;
  AI: Ai;
  AI_MODEL: string;
  TITLE_MODEL: string;
  LOOKAHEAD_DAYS: string;
  BATCH_SIZE: string;
  // "false" hides every event image on the website and in messages.
  SHOW_IMAGES?: string;
  TELEGRAM_BOT_TOKEN?: string;
  // The bot's username without "@". Used for the t.me link at registration.
  TELEGRAM_BOT_USERNAME?: string;
  // Only for local tests. Points the bot at a fake Telegram API.
  TELEGRAM_API_BASE?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  DISCORD_WEBHOOK_URL?: string;
  ADMIN_TOKEN?: string;
  // The address of this website, without a trailing slash. Messages link to its event pages.
  SITE_URL?: string;
}

export const CATEGORY_EN: Record<string, string> = {
  "伝統行事": "Traditional Events",
  "特別公開": "Special Openings",
  "アート／音楽／劇場": "Art / Music / Theater",
  "まち歩き／ツアー／体験": "Tours & Experiences",
  "グルメ／マーケット／その他": "Cuisine / Markets / Other",
};

// Areas seen on ja.kyoto.travel. An area that is not here shows in Japanese only.
export const AREA_EN: Record<string, string> = {
  "市内中心部": "Central Kyoto",
  "京都御所・下鴨": "Imperial Palace / Shimogamo",
  "二条城・西陣": "Nijo Castle / Nishijin",
  "京都駅周辺": "Kyoto Station area",
  "哲学の道・岡崎": "Philosopher's Path / Okazaki",
  "祇園・清水寺": "Gion / Kiyomizu-dera",
  "三十三間堂・東福寺": "Sanjusangen-do / Tofuku-ji",
  "山科・醍醐": "Yamashina / Daigo",
  "嵯峨・嵐山": "Saga / Arashiyama",
  "桂・大原野": "Katsura / Oharano",
  "金閣寺・御室・太秦": "Kinkaku-ji / Omuro / Uzumasa",
  "上賀茂・北山・大徳寺": "Kamigamo / Kitayama / Daitoku-ji",
  "一乗寺・修学院": "Ichijoji / Shugakuin",
  "大原・八瀬・比叡山": "Ohara / Yase / Mt. Hiei",
  "鞍馬・貴船・花背": "Kurama / Kibune / Hanase",
};

export function categoryEn(ja: string | null): string | null {
  if (!ja) return null;
  return CATEGORY_EN[ja] ?? null;
}

export function areaEn(ja: string): string | null {
  return AREA_EN[ja] ?? null;
}

// Images are linked from ja.kyoto.travel, never copied.
export function withImages<T extends { image_url: string | null }>(env: Env, rows: T[]): T[] {
  if (env.SHOW_IMAGES !== "false") return rows;
  return rows.map((r) => ({ ...r, image_url: null }));
}
