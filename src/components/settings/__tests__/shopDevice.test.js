import { describe, expect, it } from "vitest";
import { deviceLine, deviceProblem } from "../shopDevice";

const ok = { online: true, seen_at: "2026-12-30T10:39:00Z", printer_ok: true, ready_version: null, sounds: [{ state: "played" }] };
const kind = (patch) => deviceProblem({ ...ok, ...patch }, new Date("2026-12-30T11:00:00Z"))?.kind;

describe("deviceProblem", () => {
	it("names the worst problem first", () => {
		expect(kind({})).toBeUndefined();
		expect(kind({ seen_at: null, online: false })).toBe("new");
		expect(kind({ online: false, printer_ok: false })).toBe("offline");
		expect(kind({ running: false, printer_ok: false })).toBe("stopped");
		expect(kind({ printer_ok: false, sounds: [{ state: "failed" }] })).toBe("printer");
		expect(kind({ sounds: [{ state: "failed" }, { state: "played" }] })).toBe("sound");
	});
	it("ignores older failures and sounds still waiting", () => {
		expect(kind({ sounds: [{ state: "played" }, { state: "failed" }] })).toBeUndefined();
		expect(kind({ sounds: [{ state: "waiting" }] })).toBeUndefined();
		expect(kind({ sounds: [] })).toBeUndefined();
	});
	it("says since when, with the day if it wasn't today", () => {
		const title = (now) => deviceProblem({ ...ok, online: false }, new Date(now)).title;
		expect(title("2026-12-30T11:00:00Z")).toBe("The laptop has been offline since 17:39");
		expect(title("2026-12-31T11:00:00Z")).toMatch(/since Wed.* 17:39$/);
	});
});

describe("deviceLine", () => {
	it("is one line for Settings", () => {
		expect(deviceLine(undefined).bad).toBeUndefined();
		expect(deviceLine({ ...ok, seen_at: null }).text).toBe("Not set up yet");
		expect(deviceLine(ok).text).toBe("Online · printer connected");
		expect(deviceLine({ ...ok, ready_version: "1.1.0" }).text).toBe("Online · update ready");
		expect(deviceLine({ ...ok, printer_ok: false })).toEqual({ text: "The printer isn’t connected", bad: true });
	});
});
