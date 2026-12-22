import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Check, Landmark, Lock, Phone, Plus, QrCode, Trash2 } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { fieldBox } from "../ui/fieldStyles";
import { IconTile, Label, Row, Switch, Tag } from "./parts";
import { useAuth } from "../../contexts/AuthContext";
import { useOrderPage, usePillowKey, useQrUrl, useSaveOrderPage, useRemoveWay, useSaveWay, useSetGeminiKey, useTestGeminiKey, useToggleWay, useWays } from "../../queries/pillow";
import { uploadQr, removeQr } from "../../api/pillow";
import { METHODS, wayLabel, waySub } from "./payWays";
import { DEFAULT_PERSONALITY } from "../../../supabase/functions/messenger/bot.ts";
import { hasAmount } from "../../../supabase/functions/messenger/shop.ts";
import { wayText } from "../../../supabase/functions/messenger/lines.ts";

// Settings › Pillow sheets (docs/overhaul/mockups/2026-12-20-pillow-setup.html and -payments.html):
// the Gemini key, the personality and shop notes, and the ways to pay.

const when = (at) => (at ? format(new Date(at), "d MMM, HH:mm") : "");
const AMOUNT_ERROR = (text) => {
	const m = text.match(/฿\s*[\d၀-၉][\d၀-၉,.]*|[\d၀-၉][\d၀-၉,.]*\s*(฿|baht|thb|บาท|ဘတ်|kyats?|ks|mmk|ကျပ်)/i);
	return `“${m?.[0] ?? "That"}” is an amount. Pillow takes prices from the menu and fees from the fee list, so amounts can’t go here.`;
};

// ---- Gemini key: paste, test, save. Only the last 4 characters ever come back.
export const KeySheet = ({ open, onClose }) => {
	const { data: meta = {} } = usePillowKey();
	const setKey = useSetGeminiKey();
	const test = useTestGeminiKey();
	const [key, setKeyText] = useState("");
	useEffect(() => {
		if (open) setKeyText("");
		if (open) test.reset();
	}, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- a clean box each time it opens

	const save = () =>
		setKey
			.mutateAsync(key.trim())
			.then(onClose)
			.catch(() => {}); // the shared toast says what failed
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Gemini key"
			description="Every message Pillow reads uses this key"
			footer={
				<>
					<Button variant="outline" className="!flex-none px-4" disabled={!key.trim()} loading={test.isPending} onClick={() => test.mutate(key)}>
						Test key
					</Button>
					<Button className="flex-1" disabled={key.trim().length < 20} loading={setKey.isPending} onClick={save}>
						Save key
					</Button>
				</>
			}>
			<Label>Key now</Label>
			<div className="rounded-[10px] bg-base-200 px-3 py-2.5 text-[13.5px] leading-normal">
				{meta.last4 ? (
					<>
						<b className="font-semibold tracking-wide">••••••••••••{meta.last4}</b>
						<span className="block text-muted">
							Changed {when(meta.at)}
							{meta.by ? ` by ${meta.by}` : ""}
						</span>
					</>
				) : (
					<span className="text-muted">Not set here yet: Pillow uses the key on the server</span>
				)}
			</div>
			<div className="mt-3.5">
				<Field label="New key" type="password" autoComplete="off" spellCheck={false} placeholder="Paste the new key" value={key} onChange={(e) => setKeyText(e.target.value)} className="!mb-0" />
			</div>
			{test.isSuccess && (
				<p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-success">
					<Check size={14} aria-hidden />
					Key works: Google accepted it
				</p>
			)}
			{test.isError && <p className="mt-1.5 text-[12.5px] leading-snug text-error-content">Key refused: {test.error?.message}</p>}
			<p className="mt-1.5 text-[12.5px] leading-snug text-muted">
				Make one at aistudio.google.com. It is saved encrypted; once saved, nobody can read it back here, only its last 4 characters.
			</p>
		</Sheet>
	);
};

// ---- Personality and shop notes: plain text, saved into the pillow setting with who changed it.
const TEXTS = {
	personality: { title: "Personality", sd: "How Pillow sounds to customers", label: "How Pillow talks", def: DEFAULT_PERSONALITY },
	shopNotes: { title: "Shop notes", sd: "Facts Pillow should know", label: "Notes", hint: "One per line", def: "" },
};
const LOCKED = [
	"Never writes a price, fee or total: the code does",
	"Hands Thai messages to you",
	"Says she’s an AI when asked, never a person",
	"Answers in the form the order steps need",
];

export const TextSettingSheet = ({ open, onClose, field, settings, onSave, saving }) => {
	const t = TEXTS[field];
	const { user } = useAuth();
	const saved = settings?.[field] || t.def;
	const [text, setText] = useState(saved);
	useEffect(() => {
		if (open) setText(saved);
	}, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- a fresh copy each time it opens

	const bad = hasAmount(text);
	const at = settings?.[`${field}At`];
	const by = settings?.[`${field}By`];
	const save = () =>
		onSave({ [field]: text.trim() === t.def ? "" : text.trim(), [`${field}At`]: new Date().toISOString(), [`${field}By`]: user?.full_name || user?.email || null })
			.then(onClose)
			.catch(() => {}); // the shared toast says what failed
	const id = `pillow-${field}`;
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title={t.title}
			description={t.sd}
			footer={
				<>
					{field === "personality" && (
						<Button variant="ghost" className="!flex-none px-3 text-muted" disabled={text === t.def} onClick={() => setText(t.def)}>
							Reset to default
						</Button>
					)}
					<Button className="flex-1" disabled={bad || (field === "personality" && !text.trim())} loading={saving} onClick={save}>
						Save
					</Button>
				</>
			}>
			<Label htmlFor={id} hint={at ? `Edited ${format(new Date(at), "d MMM")}${by ? ` by ${by}` : ""}` : t.hint}>
				{t.label}
			</Label>
			<textarea
				id={id}
				aria-label={t.label}
				value={text}
				rows={7}
				onChange={(e) => setText(e.target.value)}
				placeholder={field === "shopNotes" ? "We're closed on 31 Dec and 1 Jan." : undefined}
				className={`w-full rounded-field border bg-base-100 px-3 py-2.5 text-[15px] leading-relaxed outline-none focus:ring-3 ${
					bad ? "border-error focus:ring-error/15" : "border-base-300 focus:border-primary focus:ring-primary/25"
				}`}
			/>
			{bad && <p className="mt-1.5 text-[12.5px] leading-snug text-error-content">{AMOUNT_ERROR(text)}</p>}
			{field === "personality" ? (
				<>
					<Label hint="Can’t be edited">
						<span className="inline-flex items-center gap-1">
							<Lock size={13} aria-hidden />
							Always on
						</span>
					</Label>
					<ul className="list-disc rounded-[10px] bg-base-200 py-2.5 pl-8 pr-3 text-[13px] leading-relaxed text-muted">
						{LOCKED.map((r) => (
							<li key={r}>{r}</li>
						))}
					</ul>
				</>
			) : (
				<p className="mt-1.5 text-[12.5px] leading-snug text-muted">For things the case book missed: closed days, pickup spots, dishes people call by another name.</p>
			)}
		</Sheet>
	);
};

// ---- Payment methods: each method's ways to pay; tap one to edit it, or add a missing one.
const KIND_ICON = { qr: QrCode, account: Landmark, phone: Phone };
const BANKS = [
	["KBank", "KBank (Kasikorn)"],
	["SCB", "SCB (Siam Commercial)"],
	["Bangkok Bank", "Bangkok Bank"],
	["Krungthai", "Krungthai"],
	["Krungsri", "Krungsri"],
	["ttb", "ttb"],
	["GSB", "GSB"],
];

const QrThumb = ({ path, size = 38 }) => {
	const { data: url } = useQrUrl(path);
	return url ? (
		<img src={url} alt="QR" style={{ width: size, height: size }} className="shrink-0 rounded-md border border-base-300 bg-white object-contain p-0.5" />
	) : (
		<IconTile icon={QrCode} />
	);
};


export const MethodSheet = ({ open, onClose, method }) => {
	const m = METHODS[method] ?? METHODS.promptpay;
	const { data: ways = [] } = useWays();
	const toggle = useToggleWay();
	const [editing, setEditing] = useState(null); // a kind
	useEffect(() => {
		if (open) setEditing(null);
	}, [open, method]);

	const mine = ways.filter((w) => w.method === method);
	const byKind = Object.fromEntries(mine.map((w) => [w.kind, w]));
	if (editing)
		return <WaySheet open={open} onClose={onClose} onBack={() => setEditing(null)} method={method} kind={editing} way={byKind[editing]} hasDefault={mine.some((w) => w.is_default)} />;

	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title={m.label}
			description={method === "promptpay" ? "The QR goes to every customer" : method === "kpay" ? "On request · kyat amount from an admin" : "Sent only when a customer asks"}
			footer={
				<Button className="flex-1" onClick={onClose}>
					Done
				</Button>
			}>
			<div className="overflow-hidden rounded-xl bg-base-200 [&>div]:border-base-300/60">
				{m.kinds
					.filter((k) => byKind[k])
					.map((k) => {
						const w = byKind[k];
						return (
							<Row
								key={k}
								lead={k === "qr" ? <QrThumb path={w.image_path} /> : <IconTile icon={KIND_ICON[k]} />}
								title={
									<>
										{w.is_default && <Tag isNew>Default</Tag>}
										{wayLabel(method, k)}
									</>
								}
								sub={waySub(w)}
								onClick={() => setEditing(k)}
								end={<Switch label={`${wayLabel(method, k)} on`} on={w.enabled} onChange={(on) => toggle.mutateAsync({ ...w, enabled: on }).catch(() => {})} />}
							/>
						);
					})}
			</div>
			{m.kinds
				.filter((k) => !byKind[k])
				.map((k) => (
					<button
						key={k}
						type="button"
						onClick={() => setEditing(k)}
						className="press mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-dashed border-base-300 text-sm text-muted">
						<Plus size={16} aria-hidden />
						Add {wayLabel(method, k).toLowerCase()}
					</button>
				))}
			<p className="mt-2 text-[12.5px] leading-snug text-muted">
				{method === "kpay"
					? "KPay is paid in kyat. Pillow sends the account and says an admin will send the kyat amount; the Admins group is asked for it, then the slip step goes on as usual."
					: "Tap a way to edit it. Off: Pillow won’t offer it, and a customer who asks for it goes to you."}
			</p>
		</Sheet>
	);
};

// One way: its details, the default switch, and exactly what the customer gets.
const WaySheet = ({ open, onClose, onBack, method, kind, way, hasDefault }) => {
	const save = useSaveWay();
	const remove = useRemoveWay();
	const [f, setF] = useState(() => ({
		bank: way?.bank ?? (kind === "account" ? (method === "kpay" ? "KBZ Pay" : "KBank") : null),
		name: way?.name ?? "",
		number: way?.number ?? "",
		is_default: way?.is_default ?? !hasDefault,
	}));
	const [file, setFile] = useState(null);
	const [busy, setBusy] = useState(false);
	const local = file ? URL.createObjectURL(file) : null;
	useEffect(() => () => local && URL.revokeObjectURL(local), [local]);
	const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
	const label = wayLabel(method, kind);
	const ready = kind === "qr" ? !!(file || way?.image_path) : !!f.number.trim();
	const draft = { method, kind, bank: kind === "account" ? f.bank : null, name: f.name.trim() || null, number: f.number.trim() || null };

	const onSave = async () => {
		setBusy(true);
		try {
			const image_path = kind === "qr" && file ? await uploadQr(method, file) : (way?.image_path ?? null);
			await save.mutateAsync({ ...(way?.id ? { id: way.id } : {}), ...draft, image_path, is_default: f.is_default, enabled: way?.enabled ?? true });
			if (file && way?.image_path) await removeQr(way.image_path).catch(() => {}); // the old picture; a leftover is harmless
			onBack();
		} catch {
			// the shared mutation toast already told the user
		} finally {
			setBusy(false);
		}
	};
	const onRemove = () =>
		remove
			.mutateAsync(way)
			.then(onBack)
			.catch(() => {});

	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title={label}
			description={METHODS[method].label}
			footer={
				<>
					{way?.id ? (
						<Button variant="ghost" className="!flex-none px-2 text-error-content" loading={remove.isPending} onClick={onRemove}>
							<Trash2 size={16} aria-hidden />
							Remove
						</Button>
					) : (
						<Button variant="ghost" className="!flex-none px-3 text-muted" onClick={onBack}>
							Back
						</Button>
					)}
					<Button className="flex-1" disabled={!ready} loading={busy} onClick={onSave}>
						Save
					</Button>
				</>
			}>
			{kind === "qr" ? (
				<>
					<Label htmlFor="way-qr">QR picture</Label>
					<div className="flex items-center gap-3">
						{local ? (
							<img src={local} alt="New QR" className="size-24 rounded-lg border border-base-300 bg-white object-contain p-1" />
						) : way?.image_path ? (
							<QrThumb path={way.image_path} size={96} />
						) : null}
						<label className="press inline-flex h-10 cursor-pointer items-center rounded-lg border border-base-300 px-3 text-sm font-semibold">
							{way?.image_path || file ? "Replace picture" : "Upload picture"}
							<input id="way-qr" type="file" accept="image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
						</label>
					</div>
				</>
			) : (
				<>
					{kind === "account" &&
						(method === "kpay" ? (
							<Field label="Wallet" value={f.bank ?? ""} onChange={set("bank")} />
						) : (
							<Field label="Bank" id="way-bank">
								<div className={fieldBox(false)}>
									<select id="way-bank" value={f.bank ?? ""} onChange={set("bank")} className="flex-1 bg-transparent outline-none">
										{BANKS.map(([v, l]) => (
											<option key={v} value={v}>
												{l}
											</option>
										))}
									</select>
								</div>
							</Field>
						))}
					<Field label="Account name" value={f.name} onChange={set("name")} />
					<Field label={kind === "phone" ? "Phone number" : "Account number"} inputMode="tel" value={f.number} onChange={set("number")} />
				</>
			)}
			<Row
				title={`Default for ${METHODS[method].label}`}
				sub={method === "promptpay" && kind !== "qr" ? `Send this when a customer asks for ${METHODS[method].label}` : "Sent when a customer names the method but not how"}
				end={<Switch label={`Default for ${METHODS[method].label}`} on={f.is_default} onChange={(on) => setF((x) => ({ ...x, is_default: on }))} />}
			/>
			{kind !== "qr" && ready && (
				<>
					<Label>What Pillow sends</Label>
					<div className="flex flex-col items-start gap-1 rounded-xl bg-base-200 p-2.5">
						{wayText("my", draft)
							.split("\n")
							.map((line) => (
								<div key={line} className="max-w-[260px] rounded-2xl rounded-bl-sm bg-base-100 px-3 py-2 text-sm leading-snug">
									{line}
								</div>
							))}
					</div>
				</>
			)}
		</Sheet>
	);
};

// ---- Delivery places: the order page's presets. Picking one needs no phone number and has a set fee.
// Each place has its buildings (none is fine); the customer picks one, we don't deliver to a room (Damian, 2026-12-22).
// Pillow's typed orders still use their own fee list (FEES in shop.ts).
export const PlacesSheet = ({ open, onClose }) => {
	const { data: page = {} } = useOrderPage();
	const save = useSaveOrderPage();
	const [rows, setRows] = useState([]);
	useEffect(() => {
		if (open) setRows((page.places ?? []).map((p) => ({ place: p.place, fee: String(p.fee), buildings: (p.buildings ?? []).join(", ") })));
	}, [open, page.places]);
	const set = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
	const clean = rows.filter((r) => r.place.trim());
	const ok = clean.every((r) => /^\d{1,4}$/.test(r.fee));
	const onSave = () =>
		save
			.mutateAsync({ ...page, places: clean.map((r) => ({ place: r.place.trim(), fee: Number(r.fee), buildings: (r.buildings ?? "").split(",").map((b) => b.trim()).filter(Boolean) })) })
			.then(onClose, () => {});
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Delivery places"
			description="Places nearby with a set fee, and their buildings (comma between them, or none). On the order page, picking one needs no phone number."
			footer={
				<Button className="w-full" onClick={onSave} disabled={!ok} loading={save.isPending}>
					Save places
				</Button>
			}>
			<ul className="flex flex-col gap-2">
				{rows.map((r, i) => {
					const name = r.place.trim() || `Place ${i + 1}`;
					return (
						<li key={i} className="flex flex-col gap-1.5 border-b border-base-200 pb-2 last:border-0">
							<div className="flex items-center gap-2">
							{/* fieldBox is w-full, so each box gets its width from a wrapper */}
							<div className="min-w-0 flex-1">
								<input
									aria-label={`Place ${i + 1}`}
									className={fieldBox(false)}
									value={r.place}
									placeholder="Place name"
									onChange={(e) => set(i, { place: e.target.value })}
								/>
							</div>
							<div className="w-24 flex-none">
								<input
									aria-label={`Fee: ${name}`}
									className={`${fieldBox(false)} text-right tabular-nums`}
									inputMode="numeric"
									value={r.fee}
									placeholder="฿"
									onChange={(e) => set(i, { fee: e.target.value.replace(/\D/g, "").slice(0, 4) })}
								/>
							</div>
							<button
								type="button"
								aria-label={`Remove ${name}`}
								onClick={() => setRows((x) => x.filter((_, j) => j !== i))}
								className="press grid size-11 place-items-center text-muted">
								<Trash2 className="size-4" aria-hidden />
							</button>
							</div>
							<input
								aria-label={`Buildings: ${name}`}
								className={fieldBox(false)}
								value={r.buildings ?? ""}
								placeholder="Buildings, e.g. A, B, Huamak (optional)"
								onChange={(e) => set(i, { buildings: e.target.value })}
							/>
						</li>
					);
				})}
			</ul>
			<button
				type="button"
				onClick={() => setRows((r) => [...r, { place: "", fee: "", buildings: "" }])}
				className="press mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-base-300 text-[14.5px] text-muted">
				<Plus className="size-4" aria-hidden />
				Add a place
			</button>
		</Sheet>
	);
};
