// The request body as a Response that fails past max bytes, counted as they arrive: Content-Length can be missing or wrong.
// The rest is read and thrown away, never kept: the server only answers once the upload has ended.
export function capped(req: Request, max: number) {
	let seen = 0;
	const counter = new TransformStream<Uint8Array, Uint8Array>({
		transform(chunk, out) {
			seen += chunk.byteLength;
			if (seen <= max) out.enqueue(chunk);
		},
		flush() {
			if (seen > max) throw new Error("body too large");
		},
	});
	return new Response(req.body?.pipeThrough(counter) ?? null, { headers: { "content-type": req.headers.get("content-type") ?? "" } });
}
