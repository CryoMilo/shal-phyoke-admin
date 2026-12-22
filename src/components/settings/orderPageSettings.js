import { format } from "date-fns";

// Defaults for app_settings.order_page keys an admin may not have saved yet (Pillow also defaults the clock: page.ts clockActions).
export const DEFAULT_FEES = [20, 29];
export const DEFAULT_CLOCK = { nudge: 2, ask: 10 };

// Is a pause on now, and its words for the row (S1/S3).
export const pauseState = (pause, now = new Date()) => {
	if (!pause || (pause.until && Date.parse(pause.until) <= now.getTime())) return null;
	if (!pause.until) return { sub: "No end time" };
	const left = Math.max(1, Math.ceil((Date.parse(pause.until) - now.getTime()) / 60_000));
	return { sub: `Until ${format(new Date(pause.until), "HH:mm")} · ${left} min left` };
};

