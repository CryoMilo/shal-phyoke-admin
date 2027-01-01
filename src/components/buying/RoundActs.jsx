import { useState } from "react";
import { addDays } from "date-fns";
import { Check, Copy, Volume2 } from "lucide-react";
import { useAddEmergency, useCancelCount, useEmergency, useIsHere, usePayRound, useStartCount } from "../../queries/buying";
import { copyText } from "../../utils/clipboard";
import { toBangkokDateString } from "../../utils/dateUtils";
import { askFirst } from "../../utils/askFirst";
import { formatBaht } from "../../utils/money";
import { Button } from "../ui/Button";
import { DatePicker } from "../ui/DatePicker";
import { TimeField } from "../ui/PickerFields";
import { Segmented } from "../ui/Segmented";
import { cleanNumber, hereText, messageFor, plural, stockText, totalOf } from "./buyingLogic";
import { Soft } from "./adminParts";
import { Low } from "./parts";
import { PickSheet } from "./PickSheet";
import { usePlay } from "./usePlay";

const Title = ({ children, sub }) => (
	<>
		<p className="text-lg font-semibold tabular-nums">{children}</p>
		{sub && <p className="mt-1 text-[15px] leading-relaxed text-muted">{sub}</p>}
	</>
);

const DAYS = [
	{ value: "today", label: "Today" },
	{ value: "tomorrow", label: "Tomorrow" },
	{ value: "other", label: "Other day" },
];

const Message = ({ vendor, text, copied, onCopied }) => {
	const [failed, setFailed] = useState(false);
	const copy = () =>
		copyText(text).then(
			() => {
				setFailed(false);
				onCopied(text);
			},
			() => setFailed(true),
		);
	return (
		<div>
			<Title>Message to {vendor}</Title>
			<pre className="mt-3 max-h-[40dvh] overflow-y-auto whitespace-pre-wrap rounded-field bg-base-200 p-4 font-sans text-[15px] leading-[1.9]">{text}</pre>
			<Button className="mt-3 w-full" variant={copied ? "secondary" : "primary"} onClick={copy}>
				{copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
				{copied ? "Copied" : "Copy message"}
			</Button>
			{failed && (
				<p role="alert" className="mt-2 text-sm text-error">
					Couldn&apos;t copy. Hold the text to copy it
				</p>
			)}
		</div>
	);
};

// Copy or tick, say when it arrives, done. onOrder gets the arrival as Bangkok time.
export const OrderAct = ({ round, list, onOrder, ordering, onClose, closing }) => {
	const [day, setDay] = useState("tomorrow");
	const [other, setOther] = useState(null);
	const [time, setTime] = useState("10:00");
	const [copiedText, setCopied] = useState(null);
	if (!list.length)
		return (
			<div>
				<Title>Nothing to buy this time</Title>
				<Button className="mt-5 w-full" loading={closing} onClick={onClose}>
					Close
				</Button>
			</div>
		);
	const message = round.by_message;
	const text = message ? messageFor(round, list) : "";
	const copied = message && copiedText === text; // changed after copying: copy it again
	const done = list.filter((l) => l.done).length;
	const rest = list.length - done;
	const date = day === "other" ? other : addDays(new Date(), day === "tomorrow" ? 1 : 0);
	const { total, none } = totalOf(list);
	const ready = date && list.some((l) => l.qty > 0 && (message || l.done));
	return (
		<div className="space-y-6">
			{total > 0 && (
				<div className="text-[15px] text-muted">
					<p>About</p>
					<p className="text-[32px] font-semibold leading-tight tabular-nums text-base-content">{formatBaht(total)}</p>
					<p className="mt-1">From the last prices you saved.{none > 0 && ` ${plural(none)} without a price ${none === 1 ? "is" : "are"} not in it.`}</p>
				</div>
			)}
			{message ? (
				<Message vendor={round.vendor} text={text} copied={copied} onCopied={setCopied} />
			) : (
				<div>
					<Title sub="Tick each item when it is in the cart.">
						{done} of {list.length} bought
					</Title>
				</div>
			)}
			<div>
				<p className="mb-2 text-[15px] font-semibold">When does it arrive?</p>
				<Segmented value={day} onChange={setDay} options={DAYS} />
				{day === "other" && <DatePicker variant="field" value={other} onChange={setOther} minDate={new Date()} className="mt-4 !mb-0" />}
				<TimeField label="Time" value={time} onChange={setTime} className="mt-4 !mb-0" />
			</div>
			<div>
				<Button className="w-full !px-2" variant={message && !copied ? "secondary" : "primary"} disabled={!ready} loading={ordering} onClick={() => onOrder(`${toBangkokDateString(date)}T${time}:00+07:00`)}>
					{message ? "I sent it" : rest && done ? `Ordered, keep ${rest} for next time` : "Ordered"}
				</Button>
				<button
					type="button"
					disabled={closing}
					onClick={async () => (await askFirst({ title: `Close ${round.vendor} without ordering?`, message: "The counts are not used.", action: "Close order" })) && onClose()}
					className="press mx-auto mt-2 flex min-h-11 items-center px-3 text-[15px] text-muted underline underline-offset-4">
					Close without ordering
				</button>
			</div>
		</div>
	);
};

const TONES = { more: "bg-error/15 text-error-content", same: "bg-success/20 text-success-content" };
const HOW = [
	{ value: "paid", label: "Paid" },
	{ value: "later", label: "Pay later" },
	{ value: "drawer", label: "From drawer" },
];

// typed: the amount. bill: what the prices say about it. prices: the corrected ones. footer: places the Save button, in reach of the thumb on small screens.
export const PayAct = ({ round, typed, setTyped, total, bill, prices, onPaid, footer = (save) => save }) => {
	const [how, setHow] = useState("paid");
	const [due, setDue] = useState(null);
	const pay = usePayRound();
	const amount = Number(typed) || null;
	const place = `Goes to Overheads, Groceries, ${round.category}`;
	const ready = how === "drawer" || (amount && (how === "paid" || due));
	return (
		<div>
			<Title>Pay {round.vendor}</Title>
			<label className="mb-3 mt-4 flex h-16 items-center gap-2 rounded-field border border-base-300 px-4 focus-within:border-primary">
				<span className="text-2xl font-semibold text-muted" aria-hidden>
					฿
				</span>
				<input
					value={typed}
					onChange={(e) => setTyped(cleanNumber(e.target.value, 7) ?? "")}
					inputMode="decimal"
					aria-label="Amount"
					placeholder="0"
					autoComplete="off"
					className="w-full bg-transparent text-2xl font-semibold tabular-nums outline-none"
				/>
			</label>
			<Segmented value={how} onChange={setHow} options={HOW} />
			{how === "later" && <DatePicker variant="field" label="Due date" value={due} onChange={setDue} minDate={new Date()} className="mt-4 !mb-0" />}
			<p className="mt-4 flex items-baseline justify-between gap-3 text-base">
				<span className="text-muted">Should be</span>
				<b className="font-semibold tabular-nums">{formatBaht(total)}</b>
			</p>
			<div role="status" className={`mt-3 rounded-field px-4 py-3.5 text-[15px] ${TONES[bill.tone] ?? "bg-base-200"}`}>
				<b className="block text-xl font-semibold leading-snug tabular-nums">{bill.title}</b>
				{bill.text}
			</div>
			<p className="mt-4 text-[15px] leading-relaxed text-muted">
				{how === "drawer" ? "Already in Daily expenses, so it isn't added to Overheads." : how === "later" ? `${place} as not paid yet.` : `${place}.`}
			</p>
			{footer(
				<Button className="w-full" disabled={!ready} loading={pay.isPending} onClick={() => pay.mutate({ round: round.id, amount, how, due: how === "later" ? toBangkokDateString(due) : undefined, prices }, { onSuccess: onPaid })}>
					Save
				</Button>,
			)}
		</div>
	);
};

// Starts the check: a person is picked and the shop hears it. checker: whose turn it would be.
export const HereAct = ({ round, checker }) => {
	const here = useIsHere();
	return (
		<div>
			<Title
				sub={
					checker
						? `${checker} will be asked to check it, and the shop speaker plays the ${round.vendor} sound.`
						: `Nobody can check it now, so check it yourself. The shop speaker plays the ${round.vendor} sound.`
				}>
				Is it here?
			</Title>
			<Button className="mt-5 w-full" loading={here.isPending} onClick={() => here.mutate(round.id)}>
				It&apos;s here
			</Button>
		</div>
	);
};

export const CheckAct = ({ round, onCheck }) => {
	const [play, playing] = usePlay();
	return (
		<div>
			<Title sub={hereText(round)}>{round.checker ? `${round.checker} is checking it` : "Nobody can check it now"}</Title>
			<div className="mt-5 grid gap-2">
				<Soft className="!h-12" disabled={playing} onClick={() => play(round.sound, round.vendor)}>
					<Volume2 className="size-5" aria-hidden />
					Play again
				</Soft>
				<Soft className="!h-12" onClick={onCheck}>
					Check it yourself
				</Soft>
			</div>
		</div>
	);
};

export const LowAct = ({ round }) => {
	const low = round.lines.filter((l) => l.low);
	if (!low.length) return <Title sub="It fills up as staff count.">Nothing low so far</Title>;
	return (
		<div>
			<p className="mb-2 flex items-center justify-between text-lg font-semibold">
				Low so far
				<span className="text-sm">
					<Low />
				</span>
			</p>
			<ul>
				{low.map((l) => (
					<li key={l.item} className="border-b border-base-200 py-2 last:border-0">
						<b className="block text-[17px] font-semibold leading-[1.7]">{l.my}</b>
						<span className="text-sm text-muted">{stockText(l)}</span>
					</li>
				))}
			</ul>
		</div>
	);
};

// Stops a count that is still open. Starting it again begins from nothing.
export const CancelCount = ({ round }) => {
	const cancel = useCancelCount();
	const onCancel = async () =>
		(await askFirst({ title: `Stop the ${round.vendor} count?`, message: "It leaves the staff's lists, and what they counted is not used.", action: "Stop count" })) && cancel.mutate(round.id);
	return (
		<button type="button" disabled={cancel.isPending} onClick={onCancel} className="press mt-4 min-h-11 text-[15px] text-error-content underline underline-offset-4">
			Cancel this count
		</button>
	);
};

// nobody: how many of its items have no one to count them, which keeps the count from opening by itself.
export const StartAct = ({ vendor, nobody, disabled }) => {
	const start = useStartCount();
	const sub = nobody
		? "Counting can't open by itself until every item has someone to count it. Choose them in Assign."
		: vendor.count_closed
			? "This count won't open again by itself. You can start it again."
			: vendor.next_order
				? "Counting opens by itself before the next order day. You can also start it now."
				: "It has no order day, so staff only count when you start it.";
	return (
		<div>
			<Title sub={sub}>{vendor.count_closed ? "Need it after all?" : vendor.next_order ? "Need it sooner?" : "Need something?"}</Title>
			<Button className="mt-5 w-full" loading={start.isPending} disabled={disabled} onClick={() => start.mutate(vendor.id)}>
				Start count now
			</Button>
		</div>
	);
};

// An emergency order opens with the first item someone needs.
export const EmergencyAct = () => {
	const [picking, setPicking] = useState(false);
	const { data } = useEmergency();
	const add = useAddEmergency();
	return (
		<div>
			<Title sub="Staff are asked what they need today.">Something ran out?</Title>
			<Button className="mt-5 w-full" disabled={!data} onClick={() => setPicking(true)}>
				Ask staff now
			</Button>
			<PickSheet choices={data?.choices ?? []} open={picking} onOpenChange={setPicking} busy={add.isPending} title="What ran out?" onPick={(ids, close) => add.mutate(ids, { onSuccess: close })} />
		</div>
	);
};
