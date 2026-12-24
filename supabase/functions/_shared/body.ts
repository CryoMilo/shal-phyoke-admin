// The request body, or null past max bytes. Counted as they arrive, since Content-Length can be missing or wrong.
// What is over the limit is read and thrown away, never kept: the server only answers once the upload has ended.
export async function capped(req: Request, max: number) {
	const parts: Uint8Array[] = [];
	let seen = 0;
	const reader = req.body?.getReader();
	for (let r = await reader?.read(); r && !r.done; r = await reader!.read()) {
		seen += r.value.byteLength;
		if (seen <= max) parts.push(r.value);
		else parts.length = 0;
	}
	return seen > max ? null : new Response(new Blob(parts as BlobPart[]), { headers: { "content-type": req.headers.get("content-type") ?? "" } });
}
