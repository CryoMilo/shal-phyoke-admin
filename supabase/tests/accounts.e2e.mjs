// End-to-end checks for PIN accounts against the LOCAL stack (supabase start; supabase db reset first).
// Run: node supabase/tests/accounts.e2e.mjs
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }));
const API = status.API_URL;
if (!/127\.0\.0\.1|localhost/.test(API)) throw new Error(`Refusing to run against ${API}: local stack only`);
const KEY = status.ANON_KEY;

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
const pinLogin = (username, pin) => call("/functions/v1/staff-login", { body: { username, pin } });
const accounts = (token, body) => call("/functions/v1/staff-accounts", { token, body });

let passed = 0;
const step = async (name, fn) => {
	await fn();
	passed++;
	console.log(`ok ${passed} - ${name}`);
};

// Auth restarts after `supabase db reset`; give it up to ~20 s.
let admin;
for (let i = 0; i < 20 && !admin; i++) {
	admin = (await call("/auth/v1/token?grant_type=password", {
		body: { email: "admin@local.test", password: "local-admin-123" },
	}).catch(() => ({ json: {} }))).json.access_token;
	if (!admin) await new Promise((r) => setTimeout(r, 1000));
}
assert.ok(admin, "admin email login works");

let deviceId;
await step("admin creates a POS device account", async () => {
	const r = await accounts(admin, { action: "create_device", username: "counter-1", pin: "123456", allowed_modules: ["pos"] });
	assert.equal(r.status, 200, JSON.stringify(r.json));
	deviceId = r.json.id;
});

await step("bad input is refused", async () => {
	assert.equal((await accounts(admin, { action: "create_device", username: "x", pin: "123456", allowed_modules: ["pos"] })).status, 400);
	assert.equal((await accounts(admin, { action: "create_device", username: "counter-2", pin: "12ab56", allowed_modules: ["pos"] })).status, 400);
	assert.equal((await accounts(admin, { action: "create_device", username: "counter-3", pin: "123456", allowed_modules: ["kitchen"] })).status, 400);
	assert.equal((await accounts(admin, { action: "create_device", username: "counter-1", pin: "123456", allowed_modules: ["pos"] })).status, 409);
});

let device;
await step("device signs in with username + PIN and gets a device role", async () => {
	const r = await pinLogin("Counter-1", "123456");
	assert.equal(r.status, 200, JSON.stringify(r.json));
	device = r.json.access_token;
	const me = await call("/auth/v1/user", { method: "GET", token: device });
	assert.equal(me.json.app_metadata.role, "device");
	assert.deepEqual(me.json.app_metadata.allowed_modules, ["pos"]);
});

await step("the raw PIN does not work directly against Supabase Auth", async () => {
	const r = await call("/auth/v1/token?grant_type=password", { body: { email: "counter-1@pin.shalphyoke.invalid", password: "123456" } });
	assert.equal(r.status, 400);
});

await step("unknown username and wrong PIN give the same message", async () => {
	const a = await pinLogin("nobody", "123456");
	const b = await pinLogin("counter-1", "000000");
	assert.equal(a.status, 401);
	assert.equal(b.status, 401);
	assert.equal(a.json.error, b.json.error);
});

await step("5 wrong PINs lock the account; the right PIN is refused while locked", async () => {
	for (let i = 0; i < 3; i++) assert.equal((await pinLogin("counter-1", "000000")).status, 401); // 4 wrong so far
	const fifth = await pinLogin("counter-1", "000000");
	assert.equal(fifth.status, 423, JSON.stringify(fifth.json));
	assert.ok(fifth.json.locked_until);
	assert.equal((await pinLogin("counter-1", "123456")).status, 423);
});

await step("a device cannot use admin actions", async () => {
	assert.equal((await accounts(device, { action: "unlock", id: deviceId })).status, 403);
	assert.equal((await accounts(device, { action: "create_device", username: "evil", pin: "123456", allowed_modules: ["pos", "menu"] })).status, 403);
	assert.equal((await accounts(undefined, { action: "unlock", id: deviceId })).status, 401);
});

await step("admin unlocks; the right PIN works again", async () => {
	assert.equal((await accounts(admin, { action: "unlock", id: deviceId })).status, 200);
	assert.equal((await pinLogin("counter-1", "123456")).status, 200);
});

await step("admin changes the device's modules", async () => {
	assert.equal((await accounts(admin, { action: "update_device", id: deviceId, allowed_modules: ["pos", "menu"] })).status, 200);
	const r = await pinLogin("counter-1", "123456");
	const me = await call("/auth/v1/user", { method: "GET", token: r.json.access_token });
	assert.deepEqual(me.json.app_metadata.allowed_modules, ["pos", "menu"]);
});

let employeeId, staff;
await step("admin creates an employee with a sign-in; the starting PIN is the birthday DDMMYY", async () => {
	const r = await accounts(admin, {
		action: "create_employee",
		employee: { name: "Test Staff", phone: "0800000000", daily_rate: 400, birth_date: "1999-03-07" },
		username: "mya",
	});
	assert.equal(r.status, 200, JSON.stringify(r.json));
	employeeId = r.json.employee.id;
	const login = await pinLogin("mya", "070399");
	assert.equal(login.status, 200, JSON.stringify(login.json));
	assert.ok(!("birth_date" in r.json.employee), "the birthday is not stored");
	staff = login.json.access_token;
	const me = await call("/auth/v1/user", { method: "GET", token: staff });
	assert.equal(me.json.app_metadata.role, "staff");
	assert.equal(me.json.app_metadata.employee_id, employeeId);
	assert.equal(me.json.app_metadata.must_change_pin, true, "staff must replace the birthday PIN");
	const menu = await call("/rest/v1/menu_items?select=id", { method: "GET", token: staff });
	assert.deepEqual(menu.json, [], "the database gives nothing until the PIN is changed");
});

await step("a failed sign-in step rolls the employee back", async () => {
	const r = await accounts(admin, {
		action: "create_employee",
		employee: { name: "Dup", phone: "1", daily_rate: 1, birth_date: "2000-01-01" },
		username: "mya", // taken
	});
	assert.equal(r.status, 409);
	const left = await call("/rest/v1/employees?name=eq.Dup&select=id", { method: "GET", token: admin });
	assert.deepEqual(left.json, []);
});

await step("staff change their own PIN; the old PIN stops working", async () => {
	assert.equal((await accounts(staff, { action: "change_own_pin", old_pin: "000000", new_pin: "246810" })).status, 401);
	const changed = await accounts(staff, { action: "change_own_pin", old_pin: "070399", new_pin: "246810" });
	assert.equal(changed.status, 200);
	assert.ok(changed.json.access_token && changed.json.refresh_token, "a fresh session comes back, so the app stays signed in");
	assert.equal((await pinLogin("mya", "070399")).status, 401);
	const again = await pinLogin("mya", "246810");
	assert.equal(again.status, 200);
	const me = await call("/auth/v1/user", { method: "GET", token: again.json.access_token });
	assert.equal(me.json.app_metadata.must_change_pin, false);
	assert.equal(me.json.app_metadata.role, "staff", "clearing the flag keeps the role");
	const menu = await call("/rest/v1/menu_items?select=id", { method: "GET", token: again.json.access_token });
	assert.ok(menu.json.length > 0, "data is visible after the change");
});

await step("admin resets a PIN; the staff member's old sessions end", async () => {
	const before = await pinLogin("mya", "246810");
	assert.equal((await accounts(admin, { action: "set_pin", id: (await accountId("mya")), pin: "111111" })).status, 200);
	const refresh = await call("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: before.json.refresh_token } });
	assert.notEqual(refresh.status, 200, "refresh token revoked");
	const after = await pinLogin("mya", "111111");
	assert.equal(after.status, 200);
	const me = await call("/auth/v1/user", { method: "GET", token: after.json.access_token });
	assert.equal(me.json.app_metadata.must_change_pin, true);
	assert.equal(me.json.app_metadata.role, "staff");
});

await step("10 parallel wrong PINs get at most 4 plain refusals, then the account is locked", async () => {
	assert.equal((await accounts(admin, { action: "create_device", username: "race-1", pin: "222222", allowed_modules: ["menu"] })).status, 200);
	const results = await Promise.all(Array.from({ length: 10 }, () => pinLogin("race-1", "999999")));
	const plain = results.filter((r) => r.status === 401).length;
	assert.ok(plain <= 4, `${plain} wrong guesses were checked`);
	assert.equal((await pinLogin("race-1", "222222")).status, 423);
});

await step("an inactive employee loses every way in: refresh, sign-in and changing the PIN", async () => {
	const before = await pinLogin("mya", "111111");
	const setActive = (is_active) => call(`/rest/v1/employees?id=eq.${employeeId}`, { method: "PATCH", token: admin, body: { is_active }, headers: { Prefer: "return=minimal" } });
	assert.equal((await setActive(false)).status, 204);
	assert.notEqual((await call("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: before.json.refresh_token } })).status, 200, "session ended");
	assert.equal((await pinLogin("mya", "111111")).status, 401);
	assert.ok([401, 403].includes((await accounts(before.json.access_token, { action: "change_own_pin", old_pin: "111111", new_pin: "333333" })).status));
	assert.equal((await setActive(true)).status, 204);
	assert.equal((await pinLogin("mya", "111111")).status, 200, "active again: the PIN works");
});

await step("deleting an employee who has delivery trips fails cleanly and keeps the account", async () => {
	const trip = await call("/rest/v1/delivery_trips", { token: admin, body: { employee_id: employeeId }, headers: { Prefer: "return=minimal" } });
	assert.equal(trip.status, 201, JSON.stringify(trip.json));
	const r = await accounts(admin, { action: "delete_employee", employee_id: employeeId });
	assert.equal(r.status, 409, JSON.stringify(r.json));
	assert.equal((await pinLogin("mya", "111111")).status, 200);
	await call(`/rest/v1/delivery_trips?employee_id=eq.${employeeId}`, { method: "DELETE", token: admin });
});

await step("deleting the employee removes their sign-in", async () => {
	assert.equal((await accounts(admin, { action: "delete_employee", employee_id: employeeId })).status, 200);
	assert.equal((await pinLogin("mya", "111111")).status, 401);
});

await step("admin deletes the device account", async () => {
	assert.equal((await accounts(admin, { action: "delete_account", id: deviceId })).status, 200);
	assert.equal((await pinLogin("counter-1", "123456")).status, 401);
});

await step("public sign-up is off", async () => {
	const r = await call("/auth/v1/signup", { body: { email: "someone@example.com", password: "password123" } });
	assert.notEqual(r.status, 200);
});

console.log(`\n${passed} checks passed`);

async function accountId(username) {
	const r = await call(`/rest/v1/shop_accounts?username=eq.${username}&select=id`, { method: "GET", token: admin });
	return r.json[0].id;
}
