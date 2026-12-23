import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

beforeAll(() => {
	(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => "" } };
});
afterEach(() => vi.unstubAllGlobals());

const { sendButton } = await import("./services.ts");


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
