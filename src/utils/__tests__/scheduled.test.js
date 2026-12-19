import { describe, it, expect } from "vitest";
import { splitScheduled, when } from "../scheduled";

describe("scheduled messages", () => {
	it("shows Bangkok time", () => {
		expect(when("2026-12-20T02:00:00Z")).toBe("Sun 20 Dec · 09:00");
	});

	it("waiting until an hour late; then skipped, listed with the sent ones, newest first", () => {
		const now = Date.parse("2026-12-20T10:00:00Z");
		const rows = [
			{ id: 1, send_at: "2026-12-17T02:00:00Z", sent_at: "2026-12-17T02:00:05Z" },
			{ id: 2, send_at: "2026-12-20T08:30:00Z", sent_at: null },
			{ id: 3, send_at: "2026-12-20T09:30:00Z", sent_at: null },
			{ id: 4, send_at: "2026-12-21T02:00:00Z", sent_at: null },
		];
		const { waiting, done } = splitScheduled(rows, now);
		expect(waiting.map((r) => r.id)).toEqual([3, 4]);
		expect(done.map((r) => r.id)).toEqual([2, 1]);
	});
});
