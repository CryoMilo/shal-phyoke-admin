import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAddClosedDays, useClosedDays, useRemoveClosedDays, useStaffAccess } from "../../queries/settings";
import { usePillow, useSavePillow } from "../../queries/pillow";
import { useBuyVendors } from "../../queries/buying";
import { askFirst } from "../../utils/askFirst";
import { toBangkokDateString } from "../../utils/dateUtils";
import { CLOSED_TEXT, addDays, closedEffects, closedOn, countDays, dayLabel, effectText, openDay, opensAt, rangeLabel, reopenLine, weekday } from "../../utils/closedDays";
import { Group, SettingsPage } from "../../components/settings/parts";
import { TextLine } from "../../components/buying/fields";
import { plural } from "../../components/buying/buyingLogic";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { SkeletonRows } from "../../components/ui/Skeleton";

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const nav = "press grid size-12 place-items-center rounded-field disabled:opacity-25";

// One month. range: the days being chosen. closed: days already closed.
const Calendar = ({ today, range, closed, openingDays, onPick }) => {
	const [month, setMonth] = useState(`${today.slice(0, 7)}-01`);
	const move = (n) => {
		const d = new Date(`${month}T00:00:00Z`);
		d.setUTCMonth(d.getUTCMonth() + n);
		setMonth(d.toISOString().slice(0, 10));
	};
	const days = Array.from({ length: 31 }, (_, i) => addDays(month, i)).filter((d) => d.slice(0, 7) === month.slice(0, 7));
	const name = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(month));
	const never = [0, 1, 2, 3, 4, 5, 6].filter((d) => !openingDays.includes(d)).map((d) => LONG[d]);
	return (
		<div className="px-4 pb-4 pt-3">
			<div className="flex min-h-12 items-center justify-between text-base font-semibold">
				<button type="button" aria-label="Month before" disabled={month <= today} onClick={() => move(-1)} className={nav}>
					<ChevronLeft className="size-5" aria-hidden />
				</button>
				<span aria-live="polite">{name}</span>
				<button type="button" aria-label="Next month" onClick={() => move(1)} className={nav}>
					<ChevronRight className="size-5" aria-hidden />
				</button>
			</div>
			<div className="grid grid-cols-7 gap-y-1 text-center">
				{WEEK.map((d) => (
					<span key={d} className="py-1.5 text-[13px] text-muted">
						{d}
					</span>
				))}
				{days.map((d) => {
					const was = closedOn(d, closed);
					const span = range && d >= range.from_day && d <= range.to_day ? range : was;
					const picked = span && span === range;
					const edge = picked && (d === range.from_day || d === range.to_day);
					const look = edge ? "bg-primary font-bold text-primary-content" : picked ? "bg-primary/30 font-medium" : was ? "bg-base-300 font-semibold" : "font-medium";
					const left = span && (d === span.from_day || weekday(d) === 0) ? "rounded-l-[10px]" : "";
					const right = span && (d === span.to_day || weekday(d) === 6) ? "rounded-r-[10px]" : "";
					return (
						<button
							key={d}
							type="button"
							style={d === month ? { gridColumnStart: weekday(d) + 1 } : undefined}
							disabled={d < today || !openingDays.includes(weekday(d)) || !!was}
							aria-pressed={!!picked}
							aria-current={d === today ? "date" : undefined}
							aria-label={`${dayLabel(d)}${was ? ", closed" : ""}`}
							onClick={() => onPick(d)}
							className={`relative h-[46px] text-base tabular-nums ${look} ${left} ${right} ${picked ? "" : "disabled:font-normal disabled:text-base-content/40"}`}>
							{Number(d.slice(8))}
							{d === today && <span className="absolute bottom-[5px] left-1/2 h-[3px] w-4 -translate-x-1/2 rounded-full bg-current" aria-hidden />}
						</button>
					);
				})}
			</div>
			<p className="mt-2.5 flex flex-wrap gap-x-4 text-[13px] text-muted">
				<span className="flex items-center gap-1.5">
					<span className="size-3.5 rounded bg-base-300" aria-hidden />
					Closed
				</span>
				{never.length > 0 && <span>{never.join(", ")} are always closed</span>}
			</p>
		</div>
	);
};

// What closing these days does. shop: { closed, openingDays, vendors, today }.
const Effects = ({ range, shop, hours }) => {
	const list = closedEffects(range, shop);
	const reopen = openDay(range.to_day, 1, shop);
	return (
		<ul className="mt-3 space-y-1.5 rounded-field bg-base-200 px-3.5 py-3 text-sm">
			{list.map((e) => (
				<li key={e.vendor + e.order}>
					<b className="font-semibold">{e.vendor}</b>, {effectText(e)}
				</li>
			))}
			{!list.length && <li>No count or order falls on it</li>}
			<li>
				Open again {dayLabel(reopen)}, {opensAt(reopen, hours)}
			</li>
		</ul>
	);
};

const Message = ({ pillow, reopen }) => {
	const saved = pillow.closed_text || CLOSED_TEXT;
	const [text, setText] = useState(saved);
	const save = useSavePillow();
	return (
		<div className="p-4">
			<label htmlFor="closed-text" className="mb-2 block text-[15px]">
				What Pillow says
			</label>
			<textarea id="closed-text" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className="min-h-[72px] w-full rounded-field bg-base-200 px-3.5 py-3 text-base leading-[1.9] outline-none focus-visible:ring-2 focus-visible:ring-primary" />
			<p className="px-3.5 pt-2 text-[15px] leading-[1.9] text-muted">
				{reopenLine(reopen, pillow.hours)}
				<span className="block text-[13px] leading-normal">Added by itself, with the day you open again</span>
			</p>
			<Button className="mt-4 w-full" disabled={!text.trim() || text.trim() === saved} loading={save.isPending} onClick={() => save.mutate({ ...pillow, closed_text: text.trim() }, { onSuccess: () => setText(text.trim()) })}>
				Save message
			</Button>
		</div>
	);
};

// Settings > Closed days (approved mockup, 2027-01-01-closed-days): holidays. Counts, orders, Pillow and the Order App follow.
const ClosedDaysPage = () => {
	const [range, setRange] = useState(null); // { from_day, to_day }, from the calendar
	const [ended, setEnded] = useState(false); // its last day was tapped too
	const [why, setWhy] = useState("");
	const [open, setOpen] = useState(null);
	const queries = [useClosedDays(), useStaffAccess(), useBuyVendors(), usePillow()];
	const [closed, access, vendors, pillow] = queries.map((q) => q.data);
	const add = useAddClosedDays();
	const remove = useRemoveClosedDays();
	const today = toBangkokDateString();

	if (!closed || !access || !vendors || !pillow)
		return (
			<SettingsPage title="Closed days">
				{queries.some((q) => q.isError) ? <ErrorState onRetry={() => queries.forEach((q) => q.isError && q.refetch())} /> : <SkeletonRows rows={6} />}
			</SettingsPage>
		);

	const shop = { closed, openingDays: access.openingDays, vendors, today };
	const clear = () => {
		setRange(null);
		setEnded(false);
		setWhy("");
	};
	const onPick = (day) => {
		if (!range || ended || day <= range.from_day) {
			setRange({ from_day: day, to_day: day });
			return setEnded(false);
		}
		// Up to the next time that is closed already.
		const next = closed.find((c) => c.from_day > range.from_day && c.from_day <= day);
		setRange({ from_day: range.from_day, to_day: next ? addDays(next.from_day, -1) : day });
		setEnded(true);
	};
	const onRemove = async (c) => {
		if (await askFirst({ title: `Open on ${rangeLabel(c.from_day, c.to_day)}?`, message: "Counts, orders and Pillow go back to normal.", action: "Open the shop" })) remove.mutate(c.id, { onSuccess: () => setOpen(null) });
	};
	return (
		<SettingsPage title="Closed days">
			<div data-grey className="space-y-7 pt-4">
				<Group title="Choose the days" sub="Tap the first day, then the last day">
					<Calendar today={today} range={range} closed={closed} openingDays={shop.openingDays} onPick={onPick} />
					{range && (
						<div className="border-t border-base-200 p-4">
							<h3 className="text-[17px] font-semibold">{rangeLabel(range.from_day, range.to_day)}</h3>
							<p className="text-sm text-muted">{ended ? plural(countDays(range.from_day, range.to_day), "day") : "Tap another day to close until then"}</p>
							<div className="mt-2">
								<TextLine label="Reason" sub="Only admins see it" value={why} onChange={setWhy} maxLength={40} />
							</div>
							<Effects range={range} shop={shop} hours={pillow.hours} />
							<div className="mt-4 flex gap-2 [&>*]:flex-1">
								<Button variant="danger" onClick={clear}>
									Cancel
								</Button>
								<Button loading={add.isPending} onClick={() => add.mutate({ ...range, why: why.trim() }, { onSuccess: clear })}>
									Close the shop
								</Button>
							</div>
						</div>
					)}
				</Group>
				<Group title="Coming up" sub="">
					{closed.map((c) => (
						<div key={c.id} className="border-t border-base-200 first:border-0">
							<button type="button" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)} className="press flex min-h-[68px] w-full items-center gap-4 px-4 py-2 text-left">
								<span className="min-w-0 flex-1">
									<b className="block text-base font-semibold">{rangeLabel(c.from_day, c.to_day)}</b>
									<span className="block text-sm text-muted">{c.why || "No reason"}</span>
								</span>
								<span className="flex-none text-sm tabular-nums text-muted">{plural(countDays(c.from_day, c.to_day), "day")}</span>
							</button>
							{open === c.id && (
								<div className="px-4 pb-3">
									<Effects range={c} shop={shop} hours={pillow.hours} />
									<button type="button" disabled={remove.isPending} onClick={() => onRemove(c)} className="press mt-1 min-h-11 text-error-content underline underline-offset-4">
										Open the shop on {c.from_day === c.to_day ? "this day" : "these days"}
									</button>
								</div>
							)}
						</div>
					))}
					{!closed.length && <p className="px-4 py-5 text-[15px] text-muted">None yet</p>}
				</Group>
				<Group title="Pillow's message" sub="Sent instead of the greeting, without the app link">
					<Message pillow={pillow} reopen={openDay(closed[0]?.to_day ?? today, 1, shop)} />
				</Group>
			</div>
		</SettingsPage>
	);
};

export default ClosedDaysPage;
