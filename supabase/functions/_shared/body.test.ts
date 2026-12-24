import { expect, it } from "vitest";
import { capped } from "./body";

// Sent in pieces, so there is no Content-Length to trust.
const chunked = (pieces: number) => {
	let i = 0;
	const body = new ReadableStream({ pull: (c) => (i++ < pieces ? c.enqueue(new TextEncoder().encode("1".repeat(100))) : c.close()) });
	return new Request("http://x", { method: "POST", body, duplex: "half" } as RequestInit);
};

it("reads a body within the limit and refuses a bigger one, without Content-Length", async () => {
	expect(await capped(chunked(2), 200).text()).toHaveLength(200);
	await expect(capped(chunked(3), 200).text()).rejects.toThrow("body too large");
});

it("still reads an uploaded photo", async () => {
	const form = new FormData();
	form.set("file", new File(["photo"], "slip.jpg", { type: "image/jpeg" }));
	const got = await capped(new Request("http://x", { method: "POST", body: form }), 5000).formData();
	expect(await (got.get("file") as File).text()).toBe("photo");
});
