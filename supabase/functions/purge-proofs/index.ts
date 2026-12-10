// POST (from pg_cron via public.purge_due_proofs) -> { removed }
// Deletes proof photos 20 minutes after their order completed or was cancelled. Storage files can only be
// deleted through the Storage API, hence this function. Guarded by a shared secret, not a user JWT.
import { json, serviceClient } from "../_shared/pin.ts";

Deno.serve(async (req) => {
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
	const secret = Deno.env.get("PURGE_PROOFS_SECRET");
	if (!secret || req.headers.get("x-purge-secret") !== secret) return json({ error: "Not allowed" }, 401);

	try {
		const db = serviceClient();
		const { data: due, error } = await db.rpc("due_proof_files");
		if (error) throw error;
		if (!due.length) return json({ removed: 0 });

		const { error: removeError } = await db.storage.from("order-proofs").remove(due.map((f) => f.name));
		if (removeError) throw removeError;
		const ids = [...new Set(due.map((f) => f.order_id))];
		const { error: clearError } = await db.from("orders").update({ proof_path: null }).in("id", ids);
		if (clearError) throw clearError;
		return json({ removed: due.length });
	} catch (e) {
		console.error("purge-proofs", e);
		return json({ error: "Purge failed" }, 500);
	}
});
