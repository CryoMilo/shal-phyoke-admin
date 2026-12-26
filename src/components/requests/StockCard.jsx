import { useState } from "react";
import { Minus, Plus, Send, Timer, Volume2 } from "lucide-react";
import { Button } from "../ui/Button";
import { isReady } from "./requestLogic";

const COOK_MINUTES = [5, 10, 15, 20, 30, 45, 60];
const TAG = { dish: "Dish", set: "Set", addon: "Add-on" };

const clock = (ms) => {
	const s = Math.max(0, Math.floor(ms / 1000));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const Shell = ({ title, since, now, children, footer }) => (
	<div className="overflow-hidden rounded-box border-2 border-base-content bg-base-100 shadow-card">
		<div className="flex items-center gap-2 bg-base-content px-3 py-2.5 text-base-100">
			<Volume2 className="size-4 flex-none" aria-hidden />
			<b className="flex-1 text-[14.5px]">{title}</b>
			{since && <span className="text-xs font-semibold tabular-nums">{clock(now - Date.parse(since))}</span>}
		</div>
		<div className="p-3">{children}</div>
		<div className="flex gap-2 border-t border-base-300 px-3 pb-3 pt-2.5">{footer}</div>
	</div>
);

// A number: typed, stepped, or picked. Empty at first, so nobody sends a count nobody made.
function Count({ n, onChange, chips }) {
	const step = "press grid size-[52px] flex-none place-items-center rounded-field bg-base-300 disabled:opacity-45";
	return (
		<>
			<div className="mt-2 flex items-center gap-2">
				<button type="button" aria-label="One less" disabled={!n} onClick={() => onChange(n - 1)} className={step}>
					<Minus className="size-5" aria-hidden />
				</button>
				<input
					inputMode="numeric"
					aria-label="How many now"
					placeholder="–"
					value={n ?? ""}
					onChange={(e) => {
						const digits = e.target.value.replace(/\D/g, "").slice(0, 3);
						onChange(digits === "" ? null : Number(digits));
					}}
					className="h-[52px] min-w-0 flex-1 rounded-field border-[1.5px] border-base-content bg-base-100 text-center text-2xl font-bold tabular-nums"
				/>
				<button type="button" aria-label="One more" onClick={() => onChange(Math.min(999, (n ?? 0) + 1))} className={step}>
					<Plus className="size-5" aria-hidden />
				</button>
			</div>
			<div className="mt-2 grid grid-cols-4 gap-2">
				{chips.map((c) => (
					<button key={c} type="button" onClick={() => onChange(c)} className="press min-h-11 rounded-field border-[1.5px] border-base-300 font-semibold">
						{c}
					</button>
				))}
			</div>
		</>
	);
}

const SendCount = ({ n, busy, onSend }) => (
	<Button className="flex-[1.5]" disabled={n == null} loading={busy} onClick={() => onSend(n)}>
		<Send className="size-4" aria-hidden />
		Send count
	</Button>
);

// The first count of an item app orders wait for (approved mockup, 2026-12-25), or of one whose safe number is sold:
// then Still plenty, onSend(null), also answers (approved mockup, 2026-12-27).
export function AskCard({ ask, now, busy, onSend }) {
	const [n, setN] = useState(null);
	const { safe } = ask;
	return (
		<Shell
			title="Count what's left"
			since={ask.since}
			now={now}
			footer={
				<>
					<SendCount n={n} busy={busy === "count"} onSend={onSend} />
					{safe && (
						<Button variant="secondary" className="flex-1 whitespace-nowrap !px-3" loading={busy === "plenty"} onClick={() => onSend(null)}>
							Still plenty
						</Button>
					)}
				</>
			}>
			<b className="block text-base leading-relaxed">{ask.name}</b>
			{ask.used.length > 0 && (
				<div className="mb-2.5 mt-0.5 text-[12.5px] text-base-content/70">
					Used by
					{ask.used.map((u, k) => (
						<div key={k}>
							<span className="mr-1.5 rounded-[5px] bg-secondary/25 px-1.5 text-[10.5px] font-extrabold uppercase text-secondary-content">{TAG[u.as] ?? u.as}</span>
							{u.as === "addon" ? `on ${u.line}` : u.line} ×{u.qty}
							{u.each > 1 ? ` (${u.each} each)` : ""}
						</div>
					))}
				</div>
			)}
			{safe && !ask.needs.length && <p className="mb-1 text-[13px] text-base-content/70">{safe.sold} sold since the last check</p>}
			<Count n={n} onChange={setN} chips={safe ? [0, 3, 5, 10] : [0, 10, 20, 30]} />
			{ask.needs.length > 0 && (
				<p className="mt-2 text-[13px] text-base-content/70">{ask.needs.length > 1 ? `App orders need ${ask.needs.join(" + ")}` : `This app order needs ${ask.needs[0]}`}</p>
			)}
			{safe && <p className="mt-2 text-[13px] text-base-content/70">Can&apos;t count yet? Still plenty sells {safe.safe} more, then asks again.</p>}
		</Shell>
	);
}

function RanOut({ item, now, busy, onAct }) {
	const [min, setMin] = useState(null);
	return (
		<Shell
			title="Ran out"
			since={item.since}
			now={now}
			footer={
				<>
					<Button className="flex-[1.5]" disabled={!min} loading={busy === "cook"} onClick={() => onAct("cook", min)}>
						Cooking
					</Button>
					<Button variant="danger" className="flex-1 whitespace-nowrap !px-3" loading={busy === "done"} onClick={() => onAct("done")}>
						No more today
					</Button>
				</>
			}>
			<b className="block text-base leading-relaxed">{item.name}</b>
			<p className="mb-2 mt-1.5 text-[14.5px]">Cooking more? Ready in</p>
			<div className="grid grid-cols-4 gap-2">
				{COOK_MINUTES.map((m) => (
					<button
						key={m}
						type="button"
						aria-pressed={min === m}
						onClick={() => setMin(m)}
						className={`press min-h-12 rounded-field border-[1.5px] text-[14.5px] font-bold last:col-span-2 ${min === m ? "border-base-content bg-base-content text-base-100" : "border-base-300"}`}>
						{m === 60 ? "1 hour" : `${m} min`}
					</button>
				))}
			</div>
		</Shell>
	);
}

function Ready({ item, now, busy, onAct }) {
	const [n, setN] = useState(null);
	const { ordered } = item;
	return (
		<Shell
			title="Ready: how many now?"
			since={item.until}
			now={now}
			footer={
				<>
					<SendCount n={n} busy={busy === "count"} onSend={(v) => onAct("count", v)} />
					<Button variant="secondary" className="flex-1" loading={busy === "more"} onClick={() => onAct("more")}>
						+5 min
					</Button>
				</>
			}>
			<b className="block text-base leading-relaxed">{item.name}</b>
			<Count n={n} onChange={setN} chips={[10, 20, 30, 40]} />
			<p className="mt-2 text-[13px] text-base-content/70">
				Count them all.
				{ordered > 0 && (
					<>
						{" "}
						{ordered} {ordered === 1 ? "is" : "are"} already ordered
						{n != null && (
							<>
								, so <b className="text-base-content">{n >= ordered ? `${n - ordered} to sell` : `${ordered - n} short`}</b>
							</>
						)}
						.
					</>
				)}
			</p>
		</Shell>
	);
}

const Cooking = ({ item, now, busy, onAct }) => (
	<div className="overflow-hidden rounded-box border-[1.5px] border-base-300 bg-base-100 shadow-card">
		<div className="flex items-center gap-3 p-3">
			<span className="grid size-10 flex-none place-items-center rounded-[10px] bg-base-200">
				<Timer className="size-5" aria-hidden />
			</span>
			<div className="min-w-0 flex-1">
				<b className="block text-base leading-relaxed">{item.name}</b>
				<p className="text-[13px] text-muted">
					Cooking · ready in <b className="tabular-nums text-base-content">{clock(Date.parse(item.until) - now)}</b>
				</p>
				{item.ordered > 0 && <p className="text-[13px] text-muted">{item.ordered} already ordered</p>}
			</div>
		</div>
		<div className="flex gap-2 border-t border-base-300 px-3 pb-3 pt-2.5">
			<Button variant="secondary" className="flex-1" loading={busy === "more"} onClick={() => onAct("more")}>
				+5 min
			</Button>
			<Button variant="secondary" className="flex-1" loading={busy === "ready"} onClick={() => onAct("ready")}>
				Ready now
			</Button>
		</div>
	</div>
);

// A shared item that ran out, cooks, or is ready to be counted.
export function ItemCard({ item, now, busy, onAct }) {
	const Card = item.state === "out" ? RanOut : isReady(item, now) ? Ready : Cooking;
	return <Card item={item} now={now} busy={busy} onAct={onAct} />;
}
