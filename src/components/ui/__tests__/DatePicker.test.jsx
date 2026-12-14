// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { DatePicker } from "../DatePicker";
import { toBangkokDateString } from "../../../utils/dateUtils";

const bkk = (s) => new Date(`${s}T12:00:00+07:00`);

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe("DatePicker", () => {
	it("won't step past maxDate", () => {
		const onChange = vi.fn();
		render(<DatePicker value={bkk("2026-12-07")} maxDate={bkk("2026-12-07")} onChange={onChange} />);
		const next = screen.getByRole("button", { name: "Next day" });
		expect(next.disabled).toBe(true);
		fireEvent.click(next);
		expect(onChange).not.toHaveBeenCalled();
	});

	it("steps back one Bangkok day", () => {
		const onChange = vi.fn();
		render(<DatePicker value={bkk("2026-12-07")} onChange={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
		expect(toBangkokDateString(onChange.mock.calls[0][0])).toBe("2026-12-06");
	});

	it("today follows Bangkok, not the phone's clock", () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2026-12-06T23:30:00Z")); // 06:30 on 7 Dec in Bangkok
		render(<DatePicker value={new Date()} onChange={() => {}} />);
		expect(screen.getByText("7 Dec 2026")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Next day" }).disabled).toBe(true);
	});

	it("month mode from 31 January goes to February", () => {
		const onChange = vi.fn();
		render(<DatePicker mode="month" value={bkk("2027-01-31")} maxDate={bkk("2027-12-31")} onChange={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: "Next month" }));
		expect(toBangkokDateString(onChange.mock.calls[0][0]).slice(0, 7)).toBe("2027-02");
	});

	it("the field variant opens its calendar inline, not as a second pop-up", () => {
		render(<DatePicker variant="field" label="Hire date" value={bkk("2026-12-07")} onChange={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: /7 Dec 2026/ }));
		expect(screen.getByRole("grid")).toBeTruthy();
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	it("tapping a day picks it and closes the calendar", () => {
		const onChange = vi.fn();
		render(<DatePicker variant="field" label="Hire date" value={bkk("2026-12-07")} onChange={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: /7 Dec 2026/ }));
		fireEvent.click(screen.getByRole("button", { name: "15" }));
		expect(toBangkokDateString(onChange.mock.calls[0][0])).toBe("2026-12-15");
		expect(screen.queryByRole("grid")).toBeNull();
	});

	it("days after maxDate can't be picked", () => {
		render(<DatePicker variant="field" value={bkk("2026-12-07")} maxDate={bkk("2026-12-07")} onChange={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: /7 Dec 2026/ }));
		expect(screen.getByRole("button", { name: "8" }).disabled).toBe(true);
	});
});
