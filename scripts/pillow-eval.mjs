// Runs the synthetic cases (supabase/functions/messenger/cases.json) through Pillow's real reading + decision code
// against Gemini, with the local menu fixture. Uses the Gemini key in supabase/functions/.env (never printed).
//   node --env-file=supabase/functions/.env --experimental-strip-types --no-warnings scripts/pillow-eval.mjs [row ...]
// Prints "row  pass/fail  what came back", then the total; exits 1 if any case fails.
globalThis.Deno = { env: { get: (k) => process.env[k] } };
const dir = new URL("../supabase/functions/messenger/", import.meta.url);
const { readFileSync } = await import("node:fs");
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const { preRead, decide, matchItems, parseFeedback } = await import(new URL("flow.ts", dir));
const { readMessage } = await import(new URL("services.ts", dir));
const { menuText } = await import(new URL("bot.ts", dir));
const { SAY } = await import(new URL("lines.ts", dir));

const fixture = load("menu.fixture.json");
// Sample ways to pay: everything set up except the PromptPay phone number (switched off).
const way = (method, kind, o = {}) => ({ method, kind, bank: null, name: "Shal Phyoke", number: "123", image_path: null, is_default: false, enabled: true, ...o });
const WAYS = [way("promptpay", "qr", { is_default: true }), way("promptpay", "account", { bank: "KBank" }), way("promptpay", "phone", { enabled: false }), way("truemoney", "qr", { is_default: true }), way("truemoney", "phone"), way("kpay", "account", { is_default: true })];
const only = process.argv.slice(2);
const cases = load("cases.json").filter((c) => !only.length || only.includes(c.row));
const PACE_MS = Number(process.env.EVAL_PACE_MS ?? 4000); // free key: about 15 calls a minute
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const AMOUNT = /฿\s*\d|\d+\s*(?:฿|ဘတ်|baht)/i; // Gemini must never write an amount

const last = (status) =>
	status && { id: "o1", number: "ORD-1", status, ride: status === "out_for_delivery" ? "https://bolt.example/1" : null, track: "https://track.example/t", proof: status === "completed" ? "proofs/o1.jpg" : null };

function check(e, c, a, reading, menu, part) {
	if (e.feedback) return parseFeedback(c.payload ?? "")?.vote === e.feedback;
	if (e.do && a.do !== e.do) return false;
	if (e.reason && a.reason !== e.reason) return false;
	if (e.line && a.text !== SAY[e.lang ?? "my"][e.line]) return false;
	if (e.contains && !a.text?.includes(e.contains)) return false;
	if (e.price_of && !a.text?.includes(String(Number(menu.find((d) => d.name_burmese.trim() === e.price_of)?.price)))) return false;
	if (e.proof && !a.proof) return false;
	const r = a.reading ?? reading;
	if (e.pay && r?.pay !== e.pay) return false;
	if (e.fulfilment && r?.fulfilment !== e.fulfilment) return false;
	if (e.address_has && !r?.address?.toLowerCase().includes(e.address_has.toLowerCase())) return false;
	if (e.address_empty && r?.address?.trim()) return false;
	const found = r ? matchItems(r.items ?? [], menu, part) : { items: [], soldOut: [], notNow: [] };
	const names = found.items.map((i) => i.name.trim());
	if (e.items && (e.items.length ? !e.items.every((n) => names.includes(n)) : names.length)) return false;
	if (e.not_items?.some((n) => names.includes(n))) return false;
	if (e.soldOut && !e.soldOut.every((n) => found.soldOut.includes(n))) return false;
	if (e.notNow && !e.notNow.every((n) => found.notNow.includes(n))) return false;
	if (e.note_has && !(r?.items ?? []).some((i) => i.note?.toLowerCase().includes(e.note_has))) return false;
	return true;
}

let pass = 0;
let noReading = 0; // Gemini said nothing (quota, key, network): stop after 3 in a row rather than fail every case
for (const c of cases) {
	const part = c.part ?? "day";
	const menu = fixture.map((d) => (c.soldOut?.includes(d.name_burmese.trim()) ? { ...d, is_active: false } : d));
	const history = c.history ?? [{ role: "customer", text: c.text }];
	const text = history[history.length - 1].text;
	const draft = c.draft && {
		id: "d1", status: c.draftStatus ?? "collecting", items: matchItems(c.draft.map((name) => ({ name })), menu).items,
		fulfilment: null, address: null, fee: null, messenger_name: null, lang: "my",
	};
	const ctx = {
		enabled: c.enabled !== false, humanHere: false, text, kinds: c.kinds ?? ["text"], state: c.state ?? "open", part,
		draft, lastOrder: last(c.lastOrder), menuLinks: { day: "https://day", night: "https://night" }, menu, name: "Test", ways: WAYS,
	};
	const pre = c.payload ? { do: "feedback" } : preRead(ctx);
	let a = pre;
	let reading = null;
	if (!a) {
		({ reading } = await readMessage(history, menuText(menu, part), draft, { lastAddress: c.lastAddress ?? null, images: [] }).catch((err) => ({ reading: null, err })));
		if (!reading && ++noReading >= 3) {
			console.log("\nGemini returned no reading 3 times in a row (quota or key?). Stopped; see the 'messenger gemini' line above.");
			process.exit(2);
		}
		if (reading) noReading = 0;
		a = decide(ctx, reading);
		await sleep(PACE_MS);
	}
	const amount = reading?.reply && AMOUNT.test(reading.reply);
	const ok = !amount && [c.expect].flat().some((e) => check(e, c, a, reading, menu, part));
	if (ok) pass++;
	const r = a.reading ?? reading;
	const got = [!reading && !pre && "NO READING", a.do, a.reason, a.text?.replace(/\n/g, " ").slice(0, 50), r && `items=${(r.items ?? []).map((i) => i.name).join("+")}`, r?.address && `addr=${r.address}`, r?.pay !== "none" && r?.pay && `pay=${r.pay}`, amount && "AMOUNT IN REPLY"]
		.filter(Boolean).join(" | ");
	console.log(`${c.row.padEnd(4)} ${ok ? "pass" : "FAIL"}  ${got}`);
}
console.log(`\n${pass}/${cases.length} passed (${Math.round((100 * pass) / cases.length)}%)`);
process.exit(pass === cases.length ? 0 : 1);
