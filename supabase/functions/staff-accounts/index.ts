// POST { action, ...params } with the caller's access token.
// Admin actions: create_device, update_device, create_employee, link_employee, set_pin, unlock,
//                delete_account, delete_employee.
// Any PIN account: change_own_pin.
import {
	cors, derivePassword, emailFor, isModuleList, isPin, isUsername, json, normUsername,
	pinFromBirthDate, pinSignIn, serviceClient,
} from "../_shared/pin.ts";

class HttpError extends Error {
	constructor(public status: number, message: string) { super(message); }
}
const fail = (status: number, message: string): never => { throw new HttpError(status, message); };

// The birthday is stored (employees is private to admins and the person since the Employees page) and makes the starting PIN.
const EMPLOYEE_FIELDS = [
	"name", "phone", "address", "position", "daily_rate", "salary", "hire_date", "is_active",
	"birthday", "shift_start", "shift_end", "bank_name", "bank_account", "photo_path",
];
const pick = (o: Record<string, unknown>, keys: string[]) =>
	Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => keys.includes(k)));

Deno.serve(async (req) => {
	if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

	try {
		const db = serviceClient();
		const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
		const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } };
		const caller = auth?.user;
		if (!caller) fail(401, "Please sign in again.");
		const role = caller!.app_metadata?.role;

		const body = await req.json().catch(() => ({}));
		const { action } = body;

		if (action === "change_own_pin") {
			if (role !== "staff" && role !== "device") fail(403, "Only PIN accounts have a PIN.");
			// Their old token lives up to an hour after they are made inactive: it must not buy a fresh session.
			const { data: own, error } = await db.from("shop_accounts").select("employees(is_active)").eq("id", caller!.id).maybeSingle();
			// deno-lint-ignore no-explicit-any
			if (error || !own || (own as any).employees?.is_active === false) fail(403, "This account is closed.");
			return json(await changeOwnPin(db, caller!.id, body.old_pin, body.new_pin));
		}

		if (role !== "admin") fail(403, "Only an admin can manage accounts.");

		switch (action) {
			case "create_device": {
				if (!isModuleList(body.allowed_modules)) fail(400, "Pick POS, Menu or both.");
				return json(await createAccount(db, { kind: "device", username: body.username, pin: body.pin, allowed_modules: body.allowed_modules }));
			}
			case "update_device": {
				if (!isModuleList(body.allowed_modules)) fail(400, "Pick POS, Menu or both.");
				const account = await getAccount(db, body.id);
				if (account.kind !== "device") fail(400, "Only device accounts have modules.");
				const { error } = await db.from("shop_accounts").update({ allowed_modules: body.allowed_modules }).eq("id", account.id);
				if (error) throw error;
				await setMetadata(db, account.id, { role: "device", allowed_modules: body.allowed_modules });
				await revokeSessions(db, account.id); // new access applies at its next sign-in
				return json({ ok: true });
			}
			case "create_employee": {
				const fields = pick(body.employee, EMPLOYEE_FIELDS);
				const wantsSignIn = body.username !== undefined && body.username !== "";
				let pin = body.pin;
				if (wantsSignIn) {
					pin ||= pinFromBirthDate(body.birth_date ?? body.employee?.birthday ?? body.employee?.birth_date);
					if (!isPin(pin)) fail(400, "Enter a birthday (it becomes the starting PIN) or a 6-digit PIN.");
					if (!isUsername(normUsername(body.username))) fail(400, "Username: 3–20 lowercase letters, numbers, dot, dash or underscore.");
					await assertUsernameFree(db, normUsername(body.username));
				}
				const { data: employee, error } = await db.from("employees").insert(fields).select().single();
				if (error) fail(400, error.message);
				if (!wantsSignIn) return json({ employee });
				try {
					const account = await createAccount(db, { kind: "staff", username: body.username, pin, employee_id: employee.id });
					return json({ employee, account });
				} catch (e) {
					await db.from("employees").delete().eq("id", employee.id); // no half-created employee
					throw e;
				}
			}
			case "link_employee": {
				const { data: employee, error } = await db.from("employees").select("id, birthday").eq("id", body.employee_id).maybeSingle();
				if (error) throw error;
				if (!employee) fail(404, "Employee not found.");
				const pin = body.pin || pinFromBirthDate(body.birth_date ?? employee!.birthday);
				if (!isPin(pin)) fail(400, "Enter their birthday (it becomes the starting PIN) or a 6-digit PIN.");
				return json(await createAccount(db, { kind: "staff", username: body.username, pin, employee_id: employee!.id }));
			}
			case "set_pin": {
				if (!isPin(body.pin)) fail(400, "The PIN must be 6 digits.");
				const account = await getAccount(db, body.id);
				await setPassword(db, account.id, body.pin);
				await db.from("shop_accounts").update({ failed_attempts: 0, locked_until: null }).eq("id", account.id);
				if (account.kind === "staff") {
					await setMetadata(db, account.id, { must_change_pin: true });
					await db.from("shop_accounts").update({ pin_change_required: true }).eq("id", account.id);
				}
				await revokeSessions(db, account.id);
				return json({ ok: true });
			}
			case "unlock": {
				const account = await getAccount(db, body.id);
				const { error } = await db.from("shop_accounts").update({ failed_attempts: 0, locked_until: null }).eq("id", account.id);
				if (error) throw error;
				return json({ ok: true });
			}
			case "delete_account": {
				const account = await getAccount(db, body.id);
				const { error } = await db.auth.admin.deleteUser(account.id); // shop_accounts row cascades
				if (error) throw error;
				return json({ ok: true });
			}
			case "delete_employee": {
				// delivery_trips cascades on employee delete (production FK), which would silently wipe trip
				// history. Refuse instead; archiving employees comes with the employee-page work.
				const { count, error: tripError } = await db.from("delivery_trips")
					.select("id", { count: "exact", head: true }).eq("employee_id", body.employee_id);
				if (tripError) throw tripError;
				if (count) fail(409, `This employee has ${count} delivery trip(s) on record, so they can't be deleted.`);
				// Read the account first: deleting the employee sets shop_accounts.employee_id to null.
				const { data: account } = await db.from("shop_accounts").select("id").eq("employee_id", body.employee_id).maybeSingle();
				const { error } = await db.from("employees").delete().eq("id", body.employee_id);
				if (error) {
					fail(409, error.code === "23503"
						? "This employee has history (delivery trips, absences…), so they can't be deleted."
						: error.message);
				}
				if (account) {
					const { error: authError } = await db.auth.admin.deleteUser(account.id);
					if (authError) throw authError;
				}
				return json({ ok: true });
			}
			default:
				fail(400, "Unknown action.");
		}
	} catch (e) {
		if (e instanceof HttpError) return json({ error: e.message }, e.status);
		console.error("staff-accounts failed", e);
		return json({ error: "Something went wrong. Please try again." }, 500);
	}
});

type Db = ReturnType<typeof serviceClient>;

async function getAccount(db: Db, id: unknown) {
	const { data, error } = await db.from("shop_accounts").select("id, username, kind").eq("id", id).maybeSingle();
	if (error) throw error;
	if (!data) fail(404, "Account not found.");
	return data!;
}

async function assertUsernameFree(db: Db, username: string) {
	const { data, error } = await db.from("shop_accounts").select("id").eq("username", username).maybeSingle();
	if (error) throw error;
	if (data) fail(409, `The username "${username}" is taken.`);
}

async function setPassword(db: Db, id: string, pin: string) {
	const { error } = await db.auth.admin.updateUserById(id, { password: await derivePassword(id, pin) });
	if (error) throw error;
}

async function revokeSessions(db: Db, id: string) {
	const { error } = await db.rpc("revoke_user_sessions", { target: id });
	if (error) throw error;
}

async function setMetadata(db: Db, id: string, app_metadata: Record<string, unknown>) {
	const { error } = await db.auth.admin.updateUserById(id, { app_metadata });
	if (error) throw error;
}

async function createAccount(
	db: Db,
	a: { kind: "staff" | "device"; username: unknown; pin: unknown; employee_id?: string; allowed_modules?: string[] },
) {
	const username = normUsername(a.username);
	if (!isUsername(username)) fail(400, "Username: 3–20 lowercase letters, numbers, dot, dash or underscore.");
	if (!isPin(a.pin)) fail(400, "The PIN must be 6 digits.");
	await assertUsernameFree(db, username);

	const app_metadata = a.kind === "staff"
		? { role: "staff", employee_id: a.employee_id, must_change_pin: true } // the admin knows the starting PIN
		: { role: "device", allowed_modules: a.allowed_modules };
	// The derived password needs the user id, so create with a throwaway password first.
	const { data, error } = await db.auth.admin.createUser({
		email: emailFor(username),
		password: crypto.randomUUID() + crypto.randomUUID(),
		email_confirm: true,
		app_metadata,
	});
	if (error) fail(error.status === 422 ? 409 : 400, error.message);
	const id = data.user!.id;
	try {
		await setPassword(db, id, a.pin as string);
		const { error: rowError } = await db.from("shop_accounts").insert({
			id, username, kind: a.kind, employee_id: a.employee_id ?? null, allowed_modules: a.allowed_modules ?? [],
			pin_change_required: a.kind === "staff",
		});
		if (rowError) fail(rowError.code === "23505" ? 409 : 400, rowError.message);
	} catch (e) {
		await db.auth.admin.deleteUser(id);
		throw e;
	}
	return { id, username, kind: a.kind };
}

async function changeOwnPin(db: Db, id: string, oldPin: unknown, newPin: unknown) {
	if (!isPin(oldPin) || !isPin(newPin)) fail(400, "PINs are 6 digits.");
	const { data: account } = await db.from("shop_accounts").select("id, username").eq("id", id).maybeSingle();
	if (!account) fail(404, "Account not found.");
	// Same attempt counting as staff-login, so this can't be used to guess PINs either.
	const { data: attempt, error } = await db.rpc("shop_account_attempt", { account_id: id });
	if (error) throw error;
	if (attempt == null) fail(423, "Too many wrong PINs. Ask an admin to unlock.");
	const check = await pinSignIn(id, account!.username, oldPin as string);
	if (check.failure) {
		if (attempt >= 5) await db.rpc("shop_account_lock", { account_id: id }); // never leave the count stuck at 5
		if (check.failure === "unavailable") fail(503, "Busy. Wait a minute and try again.");
		fail(401, "Your current PIN is wrong.");
	}
	await setPassword(db, id, newPin as string);
	await db.from("shop_accounts").update({ failed_attempts: 0 }).eq("id", id);
	await setMetadata(db, id, { must_change_pin: false });
	await db.from("shop_accounts").update({ pin_change_required: false }).eq("id", id);
	// A password change ends existing sessions; hand back a fresh one (with the flag cleared).
	const fresh = await pinSignIn(id, account!.username, newPin as string);
	return fresh.session
		? { ok: true, access_token: fresh.session.access_token, refresh_token: fresh.session.refresh_token }
		: { ok: true };
}
