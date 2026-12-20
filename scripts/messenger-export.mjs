// Read-only: saves the Page's Messenger chats from the last N days to exports/ (gitignored) for prompt work.
// Sends nothing, marks nothing seen. Token: META_PAGE_TOKEN in supabase/functions/.env.
// Usage: node scripts/messenger-export.mjs [days=21]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const env = Object.fromEntries(
	readFileSync("supabase/functions/.env", "utf8")
		.split("\n")
		.filter((l) => /^[A-Z_]+=/.test(l))
		.map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const TOKEN = env.META_PAGE_TOKEN;
if (!TOKEN) throw new Error("META_PAGE_TOKEN is empty");
const days = Number(process.argv[2] ?? 21);
const since = Date.now() - days * 864e5;
const GRAPH = "https://graph.facebook.com/v21.0";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
	await sleep(200); // stay well under Meta's rate limits
	const res = await fetch(url.startsWith("http") ? url : `${GRAPH}${url}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
	const body = await res.json();
	if (body.error) throw Object.assign(new Error(body.error.message), { code: body.error.code });
	return body;
}

const page = { id: null };
const chats = [];
let skipped = 0;
let next = "/me/conversations?platform=messenger&fields=updated_time,participants&limit=50";
outer: while (next) {
	const batch = await get(next);
	// The Page is the one participant in every chat (reading /me needs a permission this token lacks).
	if (!page.id) {
		const ids = batch.data.map((c) => (c.participants?.data ?? []).map((p) => p.id));
		page.id = ids[0]?.find((id) => ids.every((list) => list.includes(id)));
		if (!page.id || ids.length < 2) throw new Error("could not tell the Page's id from the chats");
	}
	for (const c of batch.data) {
		if (Date.parse(c.updated_time) < since) break outer; // newest first: the rest are older
		const customer = c.participants?.data?.find((p) => p.id !== page.id);
		const messages = [];
		let more = `/${c.id}/messages?fields=message,from,created_time,attachments{mime_type}&limit=100`;
		try {
			while (more) {
				const m = await get(more);
				for (const msg of m.data) {
					if (Date.parse(msg.created_time) < since) { more = null; break; }
					messages.push({
						at: msg.created_time,
						role: msg.from?.id === page.id ? "shop" : "customer",
						text: msg.message ?? "",
						attachments: (msg.attachments?.data ?? []).map((a) => a.mime_type),
					});
				}
				if (more) more = m.paging?.next ?? null;
			}
		} catch (e) {
			skipped++; // Meta refuses older messages in some chats; keep what we got
			console.error(`chat ${c.id}: ${e.message}`);
		}
		chats.push({ conversation: c.id, customer: customer?.name ?? null, messages: messages.reverse() });
		process.stdout.write(".");
	}
	next = batch.paging?.next ?? null;
}

mkdirSync("exports", { recursive: true });
const file = `exports/messenger-${new Date().toISOString().slice(0, 10)}-${days}d.json`;
writeFileSync(file, JSON.stringify({ exported_at: new Date().toISOString(), days, chats }, null, 1));
const n = chats.reduce((s, c) => s + c.messages.length, 0);
console.log(`\n${chats.length} chats, ${n} messages, ${skipped} chats cut short -> ${file}`);
