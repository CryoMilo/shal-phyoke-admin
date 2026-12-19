// Scheduled Telegram messages (Settings › Scheduled messages).
import { formatBangkokTime } from "./dateUtils";

export const GROUP_NAMES = { admin: "Admins", staff: "Shal Phyoke" };
const HOUR = 3_600_000;

// "Sun 20 Dec · 09:00", Bangkok time.
export const when = (iso) =>
	`${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", weekday: "short", day: "numeric", month: "short" }).format(new Date(iso))} · ${formatBangkokTime(iso)}`;
export const firstLine = (text) => text.split("\n").find((l) => l.trim()) ?? "";

// Waiting: not sent and not yet an hour late (the cron skips anything later). The rest went out, or was skipped.
export const splitScheduled = (rows, now = Date.now()) => ({
	waiting: rows.filter((r) => !r.sent_at && new Date(r.send_at).getTime() >= now - HOUR),
	done: rows.filter((r) => r.sent_at || new Date(r.send_at).getTime() < now - HOUR).reverse(),
});

