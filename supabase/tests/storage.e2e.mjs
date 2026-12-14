// End-to-end checks for every photo and file upload the app makes, against the LOCAL stack:
// menu photos, delivery proofs, refund photos, employee photos and documents, by role.
// Run after the other e2e files (npm run test:db).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }));
const API = status.API_URL;
if (!/127\.0\.0\.1|localhost/.test(API)) throw new Error(`Refusing to run against ${API}: local stack only`);
const KEY = status.ANON_KEY;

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
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const upload = (bucket, path, token, body = jpeg, type = "image/jpeg") =>
	call(`/storage/v1/object/${bucket}/${path}`, { token, raw: body, headers: { "Content-Type": type } });
const sign = (bucket, path, token) => call(`/storage/v1/object/sign/${bucket}/${path}`, { token, body: { expiresIn: 60 } });
const ok = (r, what) => assert.ok(r.status >= 200 && r.status < 300, `${what}: ${r.status} ${JSON.stringify(r.json)}`);
const refused = (r, what) => assert.ok(r.status >= 400, `${what} should be refused, got ${r.status}`);

let passed = 0;
const step = async (name, fn) => {
	await fn();
	passed++;
	console.log(`ok ${passed} - ${name}`);
};

const login = async (username, pin) => (await call("/functions/v1/staff-login", { body: { username, pin } })).json.access_token;
const admin = (await call("/auth/v1/token?grant_type=password", { body: { email: "admin@local.test", password: "local-admin-123" } })).json.access_token;
const accounts = (body) => call("/functions/v1/staff-accounts", { token: admin, body });
const suffix = randomUUID().slice(0, 6);
ok(await accounts({ action: "create_device", username: `st-pos-${suffix}`, pin: "135790", allowed_modules: ["pos"] }), "POS device");
ok(await accounts({ action: "create_device", username: `st-menu-${suffix}`, pin: "135790", allowed_modules: ["pos", "menu"] }), "menu device");
const pos = await login(`st-pos-${suffix}`, "135790");
const menuDevice = await login(`st-menu-${suffix}`, "135790");

const made = await accounts({ action: "create_employee", employee: { name: "Photo Staff", phone: "0", daily_rate: 1 }, username: `st-staff-${suffix}`, pin: "112233" });
ok(made, "staff employee");
const employeeId = made.json.employee.id;
const first = await login(`st-staff-${suffix}`, "112233");
ok(await call("/functions/v1/staff-accounts", { token: first, body: { action: "change_own_pin", old_pin: "112233", new_pin: "445566" } }), "PIN change");
const staff = await login(`st-staff-${suffix}`, "445566");

await step("menu photos: admin and a device with Menu upload; the public link loads; POS-only cannot", async () => {
	const path = `e2e-${suffix}.jpg`;
	ok(await upload("menu_items", path, admin), "admin upload");
	ok(await upload("menu_items", `e2e-dev-${suffix}.jpg`, menuDevice), "menu device upload");
	refused(await upload("menu_items", `e2e-pos-${suffix}.jpg`, pos), "POS-only upload");
	const pub = await fetch(`${API}/storage/v1/object/public/menu_items/${path}`);
	assert.equal(pub.status, 200);
	const del = await call(`/storage/v1/object/menu_items`, { token: admin, method: "DELETE", body: { prefixes: [path] } });
	ok(del, "admin removes it");
});

const item = (await call("/rest/v1/menu_items?is_active=eq.true&archived_at=is.null&is_combo=eq.false&select=id&limit=1", { method: "GET", token: admin })).json[0];
const order = (await rpc(pos, "create_order", {
	p: { client_request_id: randomUUID(), order_type: "delivery", customer: { name: "Ko Aung", delivery_address: "Soi 24" }, lines: [{ menu_item_id: item.id, quantity: 1 }] },
})).json;

await step("delivery proofs: POS uploads and saves it on the order; the public link loads", async () => {
	const path = `${order.id}/${randomUUID()}.jpg`;
	ok(await upload("order-proofs", path, pos), "proof upload");
	ok(await rpc(pos, "set_order_proof", { p_order_id: order.id, p_path: path }), "set_order_proof");
	assert.equal((await fetch(`${API}/storage/v1/object/public/order-proofs/${path}`)).status, 200);
});

await step("refund photos: POS uploads one and refunds with it; POS can't open it, an admin can", async () => {
	ok(await rpc(pos, "pay_order", { p_order_id: order.id, p_method: "cash" }), "paid");
	const path = `${order.id}/${randomUUID()}.jpg`;
	ok(await upload("refund-photos", path, pos), "refund photo upload");
	ok(await rpc(pos, "cancel_order", { p_order_id: order.id, p_reason: "wrong dish", p_photo_path: path }), "refund with the photo");
	refused(await sign("refund-photos", path, pos), "POS opening a refund photo");
	ok(await sign("refund-photos", path, admin), "admin opening it");
	refused(await upload("refund-photos", `${order.id}/x.jpg`, undefined), "anon upload");
});

await step("employee photos: admin uploads; staff upload their own, not someone else's; the shop can open them", async () => {
	ok(await upload("employee-photos", `${employeeId}/${Date.now()}.jpg`, admin), "admin upload");
	const own = `${employeeId}/${Date.now() + 1}.jpg`;
	ok(await upload("employee-photos", own, staff), "staff own upload");
	ok(await rpc(staff, "set_my_photo", { p_path: own }), "set_my_photo");
	refused(await upload("employee-photos", `${randomUUID()}/x.jpg`, staff), "staff upload to another folder");
	ok(await sign("employee-photos", own, pos), "the shop opens it");
});

await step("employee documents: admin uploads a photo and a PDF; staff read their own; POS cannot", async () => {
	const base = `${employeeId}/${randomUUID()}`;
	ok(await upload("employee-documents", `${base}/1.jpg`, admin), "admin photo");
	ok(await upload("employee-documents", `${base}/2.pdf`, admin, pdf, "application/pdf"), "admin PDF");
	ok(await sign("employee-documents", `${base}/2.pdf`, staff), "staff open their own");
	refused(await sign("employee-documents", `${base}/2.pdf`, pos), "POS opening a document");
	refused(await upload("employee-documents", `${base}/3.jpg`, staff), "staff uploading a document");
});

console.log(`\n${passed} storage checks passed`);
