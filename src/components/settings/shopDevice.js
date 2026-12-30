import { formatBangkokTime } from "../../utils/dateUtils";

const day = (at) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", weekday: "short", day: "numeric", month: "short" }).format(new Date(at));
export const since = (at, now = new Date()) => (day(at) === day(now) ? formatBangkokTime(at) : `${day(at)}, ${formatBangkokTime(at)}`);

// What needs a look, worst first: { kind, title, text } or null.
export const deviceProblem = (d, now) => {
	if (!d) return null;
	if (!d.seen_at) return { kind: "new", title: "No laptop is connected yet", text: "Install the app on the shop laptop and sign in with a device account that has “Shop laptop”." };
	if (!d.online) return { kind: "offline", title: `The laptop has been offline since ${since(d.seen_at, now)}`, text: "Check that it’s on and has internet. Tickets up to 20 minutes old print when it’s back." };
	if (d.running === false) return { kind: "stopped", title: "Printing has stopped on the laptop", text: "Restart it below. Tickets up to 20 minutes old print when it’s back." };
	if (!d.printer_ok) return { kind: "printer", title: "The printer isn’t connected", text: "Check its power and USB cable. Tickets up to 20 minutes old print when it’s back." };
	if (d.sounds[0]?.state === "failed") return { kind: "sound", title: "The last sound didn’t play", text: "Check that the speaker is on and plugged in, then test it." };
	return null;
};

// How updating the print programs went, by the laptop's note.
export const CODE_NOTES = {
	done: "Done. Send a test print to check",
	same: "Already the newest version",
	open: "Only while the shop is closed",
	hands: "This update needs someone at the laptop",
	undone: "The update didn’t work, so the old version is back",
};

// A saved update that has run while nobody looked: { bad, text }, or null.
export const savedResult = (s, now) => {
	if (!s || s.status === "pending" || s.status === "printing") return null;
	const at = since(s.at, now);
	if (s.status === "failed") return { bad: true, text: `${CODE_NOTES[s.note] ?? "The saved update didn’t finish"} (${at})` };
	return { bad: false, text: s.note === "same" ? `Nothing new to update (${at})` : `Updated ${at}. Send a test print to check` };
};

// One line for Settings.
export const deviceLine = (d) => {
	if (!d) return { text: "Tickets, sounds, updates" };
	const problem = deviceProblem(d);
	if (problem?.kind === "new") return { text: "Not set up yet" };
	if (problem) return { text: problem.title, bad: true };
	return { text: d.ready_version ? "Online · update ready" : "Online · printer connected" };
};
