// End-to-end checks for the order status link against the LOCAL stack: the customer's read, the public live
// topic, proof photo upload and the purge. Run after orders.e2e.mjs (npm run test:db).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }));
const API = status.API_URL;
if (!/127\.0\.0\.1|localhost/.test(API)) throw new Error(`Refusing to run against ${API}: local stack only`);
const KEY = status.ANON_KEY;
const SERVICE = status.SERVICE_ROLE_KEY;
const SECRET = readFileSync(new URL("../functions/.env", import.meta.url), "utf8").match(/^PURGE_PROOFS_SECRET=(.*)$/m)[1];

const call = async (path, { token, body, method = "POST", headers = {}, raw } = {}) => {
	const res = await fetch(`${API}${path}`, {
		method,
		headers: { apikey: KEY, Authorization: `Bearer ${token ?? KEY}`, ...(raw ? {} : { "Content-Type": "application/json" }), ...headers },
		body: raw ?? (body ? JSON.stringify(body) : undefined),
	});
	const text = await res.text();
	let json;
	try { json = JSON.parse(text); } catch { json = text; }
	return { status: res.status, json };
};
const rpc = (token, fn, body) => call(`/rest/v1/rpc/${fn}`, { token, body });

let passed = 0;
const step = async (name, fn) => {
	await fn();
	passed++;
	console.log(`ok ${passed} - ${name}`);
};

const admin = (await call("/auth/v1/token?grant_type=password", { body: { email: "admin@local.test", password: "local-admin-123" } })).json.access_token;
const made = await call("/functions/v1/staff-accounts", {
	token: admin, body: { action: "create_device", username: "link-pos", pin: "135790", allowed_modules: ["pos"] },
});
assert.equal(made.status, 200, JSON.stringify(made.json));
const pos = (await call("/functions/v1/staff-login", { body: { username: "link-pos", pin: "135790" } })).json.access_token;
const item = (await call("/rest/v1/menu_items?is_active=eq.true&archived_at=is.null&is_combo=eq.false&select=id&limit=1",
	{ method: "GET", token: admin })).json[0];

const o = (await rpc(pos, "create_order", {
	p: { client_request_id: randomUUID(), order_type: "delivery", customer: { name: "Ko Aung", delivery_address: "Soi 24" },
		lines: [{ menu_item_id: item.id, quantity: 1 }] },
})).json;
const token = (await rpc(pos, "order_link", { p_order_id: o.id })).json;

await step("the customer (anon) reads the order by its link", async () => {
	const r = await rpc(undefined, "get_order_status", { p_token: token });
	assert.equal(r.status, 200, JSON.stringify(r.json));
	assert.equal(r.json.state, "open");
	assert.equal(r.json.order_number, o.order_number);
});

await step("the customer hears a change on the public topic, with nothing in it", async () => {
	const client = createClient(API, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
	const got = new Promise((resolve) => {
		const timer = setTimeout(() => resolve(null), 5000);
		client.channel(`track:${token}`).on("broadcast", { event: "changed" }, ({ payload }) => {
			clearTimeout(timer);
			resolve(payload ?? {});
		}).subscribe();
	});
	await new Promise((r) => setTimeout(r, 1500));
	const out = await rpc(pos, "set_out_for_delivery", { p_order_id: o.id });
	assert.equal(out.status, 200, JSON.stringify(out.json));
	const heard = await got;
	await client.removeAllChannels();
	assert.ok(heard, "anon got the message");
	assert.deepEqual(Object.keys(heard).filter((k) => k !== "id"), []);
});

const path = `${o.id}/${randomUUID()}.jpg`;
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");

await step("a POS account uploads a proof photo; anon cannot", async () => {
	const up = await call(`/storage/v1/object/order-proofs/${path}`, { token: pos, raw: jpeg, headers: { "Content-Type": "image/jpeg" } });
	assert.equal(up.status, 200, JSON.stringify(up.json));
	const anonUp = await call(`/storage/v1/object/order-proofs/${o.id}/x.jpg`, { raw: jpeg, headers: { "Content-Type": "image/jpeg" } });
	assert.notEqual(anonUp.status, 200);
	const set = await rpc(pos, "set_order_proof", { p_order_id: o.id, p_path: path });
	assert.equal(set.status, 200, JSON.stringify(set.json));
	const pub = await fetch(`${API}/storage/v1/object/public/order-proofs/${path}`);
	assert.equal(pub.status, 200);
});

await step("purge-proofs refuses a wrong secret, then deletes photos 20 min after completion, leftovers too", async () => {
	const leftover = `${o.id}/${randomUUID()}.jpg`; // uploaded, but never saved to the order
	const up = await call(`/storage/v1/object/order-proofs/${leftover}`, { token: pos, raw: jpeg, headers: { "Content-Type": "image/jpeg" } });
	assert.equal(up.status, 200, JSON.stringify(up.json));
	await call(`/rest/v1/orders?id=eq.${o.id}`, {
		method: "PATCH", token: SERVICE, headers: { apikey: SERVICE },
		body: { closed_at: new Date(Date.now() - 21 * 60 * 1000).toISOString() },
	});
	const wrong = await call("/functions/v1/purge-proofs", { body: {}, headers: { "x-purge-secret": "nope" } });
	assert.equal(wrong.status, 401);
	const r = await call("/functions/v1/purge-proofs", { body: {}, headers: { "x-purge-secret": SECRET } });
	assert.equal(r.status, 200, JSON.stringify(r.json));
	assert.ok(r.json.removed >= 2);
	for (const p of [path, leftover]) {
		const pub = await fetch(`${API}/storage/v1/object/public/order-proofs/${p}`);
		assert.notEqual(pub.status, 200, p);
	}
	const row = (await call(`/rest/v1/orders?id=eq.${o.id}&select=proof_path`, { method: "GET", token: SERVICE, headers: { apikey: SERVICE } })).json[0];
	assert.equal(row.proof_path, null);
});

console.log(`\n${passed} checks passed`);
process.exit(0);
