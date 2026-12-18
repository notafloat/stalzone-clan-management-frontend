// Local stand-in for a hosted scheduler: calls the tracker every 5 minutes while it runs.
// Needs the app running too. Start with: npm run tracker
// With TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID set, it also tells that chat when tracking stops
// working and when it works again, because the history of those minutes is lost for good.
const INTERVAL_MS = 5 * 60 * 1000;
/** A restart of the app or a short outage of the game's API isn't worth a message. */
const ALERT_AFTER_MS = 30 * 60 * 1000;
const url = new URL("/api/cron/track", process.env.APP_URL);
const telegram = {
  token: process.env.TELEGRAM_BOT_TOKEN,
  chat: process.env.TELEGRAM_CHAT_ID,
  api: process.env.TELEGRAM_API_URL || "https://api.telegram.org",
};

let failingSince = null;
let hasAlerted = false;

async function tell(text) {
  if (!telegram.token || !telegram.chat) return;
  try {
    const res = await fetch(
      `${telegram.api}/bot${telegram.token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: telegram.chat, text }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    // The token is part of the address, so only the status is logged.
    if (!res.ok) console.error(`Telegram answered ${res.status}`);
  } catch {
    console.error("Could not reach Telegram");
  }
}

/** Why this run didn't track anything, or null if it did. */
async function track() {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    const text = await res.text();
    console.log(new Date().toLocaleTimeString(), res.status, text);
    if (!res.ok) return `сайт ответил ${res.status}`;
    const { checked, failed } = JSON.parse(text);
    // Every player failing means the game's API is down.
    return checked > 0 && failed === checked ? "API игры не отвечает" : null;
  } catch (error) {
    console.error(
      new Date().toLocaleTimeString(),
      `Could not reach ${url}:`,
      error.message,
    );
    return "сайт не отвечает";
  }
}

async function run() {
  const problem = await track();
  const now = Date.now();
  if (!problem) {
    if (hasAlerted) {
      const minutes = Math.round((now - failingSince) / 60_000);
      await tell(`MOZG: трекер снова работает. Не записано ~${minutes} мин.`);
    }
    failingSince = null;
    hasAlerted = false;
    return;
  }
  failingSince ??= now;
  if (!hasAlerted && now - failingSince >= ALERT_AFTER_MS) {
    hasAlerted = true;
    await tell(
      `MOZG: трекер не работает уже ${Math.round((now - failingSince) / 60_000)} мин (${problem}). Входы и смены званий за это время не записываются.`,
    );
  }
}

await run();
setInterval(run, INTERVAL_MS);
