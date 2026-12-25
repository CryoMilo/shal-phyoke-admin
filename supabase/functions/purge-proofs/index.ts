// POST (from pg_cron via public.purge_due_proofs) -> { removed }
// Deletes delivery proof photos 20 minutes after their order completed or was cancelled, refund photos after 60 days,
// app order slips 30 days after the request ended, check-in photos after 60 days, and Pillow's replaced greeting pictures 7 days after the change. Storage files can only be
// deleted through the Storage API, hence this function. Guarded by a shared secret, not a user JWT.
import { json, serviceClient } from "../_shared/pin.ts";
import { sameSecret } from "../_shared/secret.ts";

Deno.serve(async (req) => {
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
	if (!sameSecret(req.headers.get("x-purge-secret"), Deno.env.get("PURGE_PROOFS_SECRET") ?? "")) return json({ error: "Not allowed" }, 401);

	try {
		const db = serviceClient();
		// Delivery proofs 20 minutes after closing; refund photos after 60 days; slips 30 days after the request ended.
		const kinds = [
			{ rpc: "due_proof_files", bucket: "order-proofs", column: "proof_path" },
			{ rpc: "due_refund_photos", bucket: "refund-photos", column: "refund_photo_path" },
			{ rpc: "due_slip_files", bucket: "order-slips", column: "slip_url", table: "bot_orders" },
			{ rpc: "due_check_in_photos", bucket: "check-in-photos", column: "photo_path", table: "staff_check_ins" },
			{ rpc: "due_greeting_files", bucket: "order-page" }, // no row points at an old greeting picture
		];
		let removed = 0;
		for (const k of kinds) {
			const { data: due, error } = await db.rpc(k.rpc);
			if (error) throw error;
			if (!due.length) continue;
			const { error: removeError } = await db.storage.from(k.bucket).remove(due.map((f) => f.name));
			if (removeError) throw removeError;
			removed += due.length;
			if (!k.column) continue;
			const ids = [...new Set(due.map((f) => f.order_id).filter(Boolean))];
			const { error: clearError } = await db.from(k.table ?? "orders").update({ [k.column]: null }).in("id", ids);
			if (clearError) throw clearError;
		}
		return json({ removed });
	} catch (e) {
		console.error("purge-proofs", e);
		return json({ error: "Purge failed" }, 500);
	}
});
