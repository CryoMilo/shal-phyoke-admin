// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("../../../queries/settings", () => {
	const m = () => ({ mutateAsync: vi.fn(() => Promise.resolve()), mutate: vi.fn(), isPending: false });
	return { useScheduled: () => ({ data: [], isPending: false }), useSaveScheduled: m, useCancelScheduled: m, useSendTelegramTest: m };
});
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
import ScheduledPage from "../ScheduledPage";

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
});
afterEach(cleanup);

describe("ScheduledPage", () => {
	it("picks the date and time with our own pickers, not the browser's", () => {
		render(<ScheduledPage />);
		fireEvent.click(screen.getAllByRole("button", { name: "New" })[0]);
		expect(document.querySelector("input[type=date], input[type=time]")).toBeNull();
		expect(screen.getByRole("button", { name: /^Date: \w{3} \d/ })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Time: 09:00" })).toBeTruthy();
	});
});
