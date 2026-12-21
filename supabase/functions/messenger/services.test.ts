import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

beforeAll(() => {
	(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => (k === "GEMINI_MODEL" ? "gemini-3.5-flash" : "") } };
});
afterEach(() => vi.unstubAllGlobals());

const { attempts, retryable, readMessage, timing, sendButton } = await import("./services.ts");

const ok = { candidates: [{ content: { parts: [{ text: JSON.stringify({ intent: "thanks", items: [], reply: "ကျေးဇူးပါရှင့်" }) }] } }], usageMetadata: { promptTokenCount: 10 } };
const res = (status: number, body: object = { error: { message: "busy" } }) => new Response(JSON.stringify(body), { status });
const calledModels = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => /models\/([^:]+):/.exec(String(c[0]))?.[1]);

describe("Gemini retry (Damian, 2026-12-21)", () => {
	it("tries the model twice, then the lite model", () => {
		expect(attempts("gemini-3.5-flash")).toEqual(["gemini-3.5-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]);
		expect(attempts("gemini-3.5-flash-lite")).toEqual(["gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]);
	});
	it("retries busy, rate-limited and timed-out calls only", () => {
		for (const s of [429, 500, 503, 599]) expect(retryable(s)).toBe(true);
		for (const s of [400, 403, 404]) expect(retryable(s)).toBe(false);
	});
	it("reads the answer from the lite model after two busy replies", async () => {
		timing.pauseMs = 0;
		const f = vi.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(200, ok));
		vi.stubGlobal("fetch", f);
		const out = await readMessage([{ role: "customer", text: "thanks" }], "", null);
		expect(out.reading?.intent).toBe("thanks");
		expect(calledModels(f)).toEqual(["gemini-3.5-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]);
	});
	it("gives up after three busy replies", async () => {
		timing.pauseMs = 0;
		const f = vi.fn().mockImplementation(() => Promise.resolve(res(503)));
		vi.stubGlobal("fetch", f);
		expect((await readMessage([{ role: "customer", text: "hi" }], "", null)).reading).toBeNull();
		expect(f).toHaveBeenCalledTimes(3);
	});
	it("does not retry a bad request", async () => {
		const f = vi.fn().mockImplementation(() => Promise.resolve(res(400)));
		vi.stubGlobal("fetch", f);
		expect((await readMessage([{ role: "customer", text: "hi" }], "", null)).reading).toBeNull();
		expect(f).toHaveBeenCalledTimes(1);
	});
});

describe("order page button", () => {
	it("sends a full-height web button", async () => {
		const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message_id: "m1" }), { status: 200 }));
		vi.stubGlobal("fetch", f);
		expect(await sendButton("p1", "hi", "See the menu", "https://order.example/o/t")).toBe("m1");
		const body = JSON.parse(f.mock.calls[0][1].body);
		expect(body.message.attachment.payload.template_type).toBe("button");
		expect(body.message.attachment.payload.buttons[0]).toMatchObject({ type: "web_url", url: "https://order.example/o/t", webview_height_ratio: "full" });
	});
});
