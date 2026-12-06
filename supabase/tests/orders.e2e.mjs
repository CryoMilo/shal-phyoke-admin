// End-to-end checks for the order functions against the LOCAL stack: concurrency, retries, access, realtime.
// Run after accounts.e2e.mjs (npm run test:db): node supabase/tests/orders.e2e.mjs
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }));
const API = status.API_URL;
if (!/127\.0\.0\.1|localhost/.test(API)) throw new Error(`Refusing to run against ${API}: local stack only`);
const KEY = status.ANON_KEY;
const SERVICE = status.SERVICE_ROLE_KEY; // print_jobs has no read policy: only print-bridge (service role) reads it

const call = async (path, { token, body, method = "POST", headers = {} } = {}) => {
	const res = await fetch(`${API}${path}`, {
		method,
		headers: { apikey: KEY, "Content-Type": "application/json", Authorization: `Bearer ${token ?? KEY}`, ...headers },
		body: body ? JSON.stringify(body) : undefined,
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

const admin = (await call("/auth/v1/token?grant_type=password", {
	body: { email: "admin@local.test", password: "local-admin-123" },
})).json.access_token;
assert.ok(admin, "admin email login works");

const device = async (username, modules) => {
	const made = await call("/functions/v1/staff-accounts", {
		token: admin, body: { action: "create_device", username, pin: "135790", allowed_modules: modules },
	});
	assert.equal(made.status, 200, JSON.stringify(made.json));
	const r = await call("/functions/v1/staff-login", { body: { username, pin: "135790" } });
	assert.equal(r.status, 200, JSON.stringify(r.json));
	return r.json.access_token;
};
const pos = await device("orders-pos", ["pos"]);
const menuOnly = await device("orders-menu", ["menu"]);

const item = (await call("/rest/v1/menu_items?is_active=eq.true&archived_at=is.null&is_combo=eq.false&select=id&limit=1",
	{ method: "GET", token: admin })).json[0];
assert.ok(item, "a sellable menu item is seeded");
const order = (clientRequestId) => ({
	p: { client_request_id: clientRequestId, order_type: "takeaway", lines: [{ menu_item_id: item.id, quantity: 1 }] },
});

await step("20 parallel orders get 20 distinct, consecutive numbers", async () => {
	const results = await Promise.all(Array.from({ length: 20 }, () => rpc(pos, "create_order", order(randomUUID()))));
	for (const r of results) assert.equal(r.status, 200, JSON.stringify(r.json));
	const suffixes = results.map((r) => Number(r.json.order_number.match(/(\d+)$/)[1])).sort((a, b) => a - b);
	assert.equal(new Set(suffixes).size, 20);
	assert.equal(suffixes[19] - suffixes[0], 19, `not consecutive: ${suffixes}`);
});

await step("5 parallel retries of one order make 1 order and 1 ticket", async () => {
	const id = randomUUID();
	const results = await Promise.all(Array.from({ length: 5 }, () => rpc(pos, "create_order", order(id))));
	for (const r of results) assert.equal(r.status, 200, JSON.stringify(r.json));
	assert.equal(new Set(results.map((r) => r.json.id)).size, 1);
	const tickets = await call(`/rest/v1/print_jobs?order_no=eq.${results[0].json.order_number}&select=id`, { method: "GET", token: SERVICE });
	assert.equal(tickets.json.length, 1, JSON.stringify(tickets.json));
});

await step("a menu-only device cannot create an order", async () => {
	const r = await rpc(menuOnly, "create_order", order(randomUUID()));
	assert.notEqual(r.status, 200);
	assert.equal(r.json.code, "42501", JSON.stringify(r.json));
});

// Resolves with the first broadcast on shop:orders for this order, or null after 5 s.
const listen = async (token, orderId) => {
	const client = createClient(API, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
	await client.realtime.setAuth(token);
	const got = new Promise((resolve) => {
		const timer = setTimeout(() => resolve(null), 5000);
		client.channel("shop:orders", { config: { private: true } })
			.on("broadcast", { event: "UPDATE" }, ({ payload }) => {
				if (payload.id === orderId) { clearTimeout(timer); resolve(payload); }
			})
			.subscribe();
	});
	return { got, ready: new Promise((r) => setTimeout(r, 1500)), close: () => client.removeAllChannels() };
};

await step("POS devices hear pay_order on shop:orders; menu-only devices don't", async () => {
	const o = (await rpc(pos, "create_order", order(randomUUID()))).json;
	const posEar = await listen(pos, o.id);
	const menuEar = await listen(menuOnly, o.id);
	await Promise.all([posEar.ready, menuEar.ready]);
	const paid = await rpc(pos, "pay_order", { p_order_id: o.id, p_method: "cash" });
	assert.equal(paid.status, 200, JSON.stringify(paid.json));
	const [heard, overheard] = await Promise.all([posEar.got, menuEar.got]);
	await Promise.all([posEar.close(), menuEar.close()]);
	assert.equal(heard?.payment_status, "paid", "POS device got the message");
	assert.equal(overheard, null, "menu-only device got nothing");
});

console.log(`\n${passed} checks passed`);
process.exit(0);
