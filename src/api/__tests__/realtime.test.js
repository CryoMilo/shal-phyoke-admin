import { describe, it, expect, beforeEach, vi } from "vitest";

const channels = [];
vi.mock("../../services/supabase", () => ({
	supabase: {
		realtime: { setAuth: vi.fn().mockResolvedValue() },
		channel: vi.fn((topic, opts) => {
			const ch = { topic, opts, handlers: [] };
			ch.on = vi.fn((type, filter, fn) => (ch.handlers.push({ type, filter, fn }), ch));
			ch.subscribe = vi.fn(() => ch);
			channels.push(ch);
			return ch;
		}),
		removeChannel: vi.fn(),
	},
}));

import { supabase } from "../../services/supabase";
import { subscribeShop } from "../realtime";

// The suite runs in node: a bare EventTarget stands in for document.
globalThis.document = new EventTarget();
const setVisibility = (state) => {
	Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
	document.dispatchEvent(new Event("visibilitychange"));
};
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("subscribeShop", () => {
	beforeEach(() => {
		channels.length = 0;
		vi.clearAllMocks();
		setVisibility("visible");
	});

	it("joins the private shop:orders topic once for all listeners and passes broadcasts on", async () => {
		const a = vi.fn();
		const b = vi.fn();
		const stopA = subscribeShop("shop:orders", a);
		const stopB = subscribeShop("shop:orders", b);
		await flush();
		expect(supabase.realtime.setAuth).toHaveBeenCalled();
		expect(channels).toHaveLength(1);
		expect(channels[0].topic).toBe("shop:orders");
		expect(channels[0].opts).toEqual({ config: { private: true } });
		expect(channels[0].handlers[0]).toMatchObject({ type: "broadcast", filter: { event: "*" } });

		channels[0].handlers[0].fn({ payload: { id: "o1", op: "UPDATE" } });
		expect(a).toHaveBeenCalledWith({ id: "o1", op: "UPDATE" });
		expect(b).toHaveBeenCalledWith({ id: "o1", op: "UPDATE" });

		stopA();
		expect(supabase.removeChannel).not.toHaveBeenCalled();
		stopB();
		expect(supabase.removeChannel).toHaveBeenCalledWith(channels[0]);
	});

	it("leaves while the page is hidden; on return rejoins and asks listeners to RESYNC", async () => {
		const a = vi.fn();
		const stop = subscribeShop("shop:orders", a);
		await flush();
		setVisibility("hidden");
		expect(supabase.removeChannel).toHaveBeenCalledWith(channels[0]);
		setVisibility("visible");
		await flush();
		expect(channels).toHaveLength(2);
		expect(a).toHaveBeenCalledWith({ op: "RESYNC" });
		stop();
	});
});

describe("subscribeShop topics", () => {
	beforeEach(() => {
		channels.length = 0;
		vi.clearAllMocks();
		setVisibility("visible");
	});

	it("keeps one channel per topic", async () => {
		const stopO = subscribeShop("shop:orders", vi.fn());
		const stopM = subscribeShop("shop:menu", vi.fn());
		await flush();
		expect(channels.map((c) => c.topic).sort()).toEqual(["shop:menu", "shop:orders"]);
		stopO();
		stopM();
	});
});
