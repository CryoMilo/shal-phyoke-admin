import { useEffect, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { Building2, ChevronLeft, ChevronRight, Coins, Image, Landmark, ListChecks, MessagesSquare, Pause, QrCode, ThumbsDown, ThumbsUp, Ticket, Timer, Wallet } from "lucide-react";
import { useOrderPage, usePillow, usePillowDay, useSaveOrderPage, useSavePillow, useWays } from "../../queries/pillow";
import { toBangkokDateString } from "../../utils/dateUtils";
import { hoursOf, statusLine, validRange } from "../../utils/pillowHours";
import { showToast } from "../../utils/toastUtils";
import { TimeField } from "../../components/ui/PickerFields";
import { Group, IconTile, Row, SettingsPage, Switch } from "../../components/settings/parts";
import { Segmented } from "../../components/ui/Segmented";
import { MethodSheet, PlacesSheet } from "../../components/settings/PillowSheets";
import { METHODS, wayLabel } from "../../components/settings/payWays";
import { ClockSheet, FeeButtonsSheet, PauseSheet, StampsSheet, TicksSheet } from "../../components/settings/OrderPageSheets";
import { DEFAULT_CLOCK, DEFAULT_FEES, pauseState } from "../../components/settings/orderPageSettings";
import { Button } from "../../components/ui/Button";
import { GreetingSheet } from "../../components/settings/GreetingSheet";
import { FollowUpsSheet } from "../../components/settings/FollowUpsSheet";
import pillowFace from "../../assets/bots/pillow.png";
import { couponText } from "../../utils/couponUtils";

// The greeting picture row: whether Pillow's first message carries it.
const greetingSub = (g) => (g?.path ? (g.on ? "Sending" : "Off") : "None yet");

const followUpsSub = (list = []) => {
	const on = list.filter((f) => f.on).length;
	return [on && `${on} sending`, list.length > on && `${list.length - on} off`].filter(Boolean).join(" · ") || "None yet";
};

const METHOD_ICON = { promptpay: QrCode, truemoney: Wallet, kpay: Landmark };

// What a method's row says: who gets what, from the ways that are on.
const methodSub = (method, ways) => {
	const on = ways.filter((w) => w.method === method && w.enabled);
	const names = on.filter((w) => method !== "promptpay" || w.kind !== "qr").map((w) => wayLabel(method, w.kind).toLowerCase());
	if (method === "promptpay") {
		const qr = on.some((w) => w.kind === "qr") ? "QR sent to everyone" : "No QR yet";
		return names.length ? `${qr} · ${names.join(", ")} on request` : qr;
	}
	if (!on.length) return "Not set up";
	return `On request · ${names.join(", ")}${method === "kpay" ? ", kyat amount from you" : ""}`;
};

// Monday first, as the shop's week reads; keys are getDay() numbers (0 is Sunday).
const WEEK = [
	[1, "Monday"],
	[2, "Tuesday"],
	[3, "Wednesday"],
	[4, "Thursday"],
	[5, "Friday"],
	[6, "Saturday"],
	[0, "Sunday"],
];

const shift = (day, n) => format(addDays(parseISO(day), n), "yyyy-MM-dd");
const num = (n) => (n == null ? "–" : n.toLocaleString("en-US"));

// Settings › Pillow: the Messenger bot's switch, the Order App settings, and one day's numbers.
const PillowPage = () => {
	const { data: settings, isPending } = usePillow();
	const save = useSavePillow();
	const today = toBangkokDateString();
	const [day, setDay] = useState(today);
	const { data: n } = usePillowDay(day);
	const { data: orderPage } = useOrderPage();
	const { data: ways = [] } = useWays();
	const [sheet, setSheet] = useState(null); // "pause" | "stamps" | "ticks" | "fees" | "clock" | "greeting" | "followUps" | a method
	const savePage = useSaveOrderPage();
	const [clockNow, setClockNow] = useState(() => new Date());
	useEffect(() => {
		const id = setInterval(() => setClockNow(new Date()), 30_000);
		return () => clearInterval(id);
	}, []);
	const paused = pauseState(orderPage?.pause, clockNow);

	const on = settings?.enabled ?? true;
	const hours = hoursOf(settings);
	// Saves the whole row, never before it has loaded. The shared toast says what failed.
	const put = (patch) => !isPending && save.mutateAsync({ ...settings, ...patch }).catch(() => {});
	const putDay = (d, patch) => {
		const next = { ...hours[d], ...patch };
		if (!validRange(next.from, next.to)) return showToast.error("The until time has to come after the from time.");
		put({ hours: { ...hours, [d]: next } });
	};

	const label = day === today ? "Today" : day === shift(today, -1) ? "Yesterday" : format(parseISO(day), "EEEE");

	return (
		<SettingsPage title="Pillow">
			<div className="mt-1 overflow-hidden rounded-xl bg-base-100 shadow-card">
				<div className="flex min-h-16 items-center gap-3 px-4 py-2">
					<img src={pillowFace} alt="Pillow" className="size-10 shrink-0 rounded-full object-cover" />
					<span className="min-w-0 flex-1">
						<span className="block text-[15px] font-semibold">Pillow answers Messenger</span>
						<span className="mt-px block truncate text-[13px] text-muted">{on ? `On · ${statusLine(new Date(), hours)}` : "Off · messages wait in the inbox"}</span>
					</span>
					<Switch label="Pillow answers Messenger" on={on} disabled={isPending} onChange={(v) => put({ enabled: v })} />
				</div>
			</div>
			<p className="px-1 pt-1.5 text-[12.5px] leading-snug text-muted">
				{on
					? "Turn it off and Pillow stays quiet: customers' messages wait in the Page inbox for you, and an order in progress carries on from its step when you turn it back on."
					: "Pillow is off. Nothing is sent to customers; answer them from the Page inbox. Turn it on and an open order carries on from its step."}
			</p>

			<div className={on ? "" : "opacity-55"}>
				{/* Pause first: it is the one used in a rush (mockups S1/S3). */}
				<Group
					title="App orders"
					help={
						paused
							? "The order page says it isn't taking orders. Requests already sent carry on."
							: "For a rush or a short break. The order page stops taking new orders; requests already sent carry on."
					}>
					{paused ? (
						<div className="flex items-center gap-3 bg-warning/25 px-4 py-2.5">
							<span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-warning text-warning-content">
								<Pause className="size-4" aria-hidden />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block text-[15px] font-semibold">App orders paused</span>
								<span className="mt-px block text-[13px] text-base-content/70">{paused.sub}</span>
							</span>
							<Button size="sm" loading={savePage.isPending} onClick={() => savePage.mutate({ ...orderPage, pause: null })}>
								Resume
							</Button>
						</div>
					) : (
						<Row lead={<IconTile icon={Pause} />} title="Pause app orders" sub="Taking orders" onClick={() => setSheet("pause")} />
					)}
				</Group>

				<Group title="Hours" help="Bangkok time, first message to last orders. Outside these hours Pillow stays quiet and messages wait in the Page inbox. An order already started is finished.">
					{WEEK.map(([d, name]) => (
						<Row
							key={d}
							title={name}
							sub={hours[d].on ? null : "Quiet all day"}
							end={
								<>
									{hours[d].on && (
										<span className="flex shrink-0 items-center gap-1.5">
											<TimeField bare size="sm" label={`${name} · from`} value={hours[d].from} onChange={(from) => putDay(d, { from })} className="w-[66px]" />
											<span className="text-muted" aria-hidden>
												–
											</span>
											<TimeField bare size="sm" label={`${name} · until`} value={hours[d].to} onChange={(to) => putDay(d, { to })} className="w-[66px]" />
										</span>
									)}
									<Switch label={`Pillow on ${name}`} on={hours[d].on} disabled={isPending} onChange={(v) => putDay(d, { on: v })} />
								</>
							}
						/>
					))}
				</Group>

				<Group title="Setup" help="Changes reach Pillow with the next message she answers.">
					<Row
						lead={<IconTile icon={Building2} />}
						title="Delivery places"
						sub={orderPage?.places?.length ? `${orderPage.places.length} places · order page` : "None yet"}
						onClick={() => setSheet("places")}
					/>
					<Row lead={<IconTile icon={Image} />} title="Greeting picture" sub={greetingSub(settings?.greeting)} onClick={() => setSheet("greeting")} />
					<Row lead={<IconTile icon={MessagesSquare} />} title="Follow-up messages" sub={followUpsSub(settings?.follow_ups)} onClick={() => !isPending && setSheet("followUps")} />
					<Row
						lead={<IconTile icon={Ticket} />}
						title="Stamps & coupon"
						sub={`฿${orderPage?.stamp_per ?? 100} a stamp · ${orderPage?.coupon_stamps ?? 10} stamps = ${couponText({ amount: orderPage?.coupon_value ?? 69, percent: orderPage?.coupon_percent })} off`}
						onClick={() => setSheet("stamps")}
					/>
					<Row
						lead={<IconTile icon={ListChecks} />}
						title="Special-request ticks"
						sub={orderPage?.ticks?.length ? `${orderPage.ticks.length} tick${orderPage.ticks.length === 1 ? "" : "s"}` : "None yet"}
						onClick={() => setSheet("ticks")}
					/>
					<Row
						lead={<IconTile icon={Coins} />}
						title="Fee buttons"
						sub={(orderPage?.fees ?? DEFAULT_FEES).map((f) => `฿${f}`).join(" · ")}
						onClick={() => setSheet("fees")}
					/>
					<Row
						lead={<IconTile icon={Timer} />}
						title="Request clock"
						sub={`Remind every ${orderPage?.clock?.nudge ?? DEFAULT_CLOCK.nudge} min · ask at ${orderPage?.clock?.ask ?? DEFAULT_CLOCK.ask} min`}
						onClick={() => setSheet("clock")}
					/>
				</Group>

				<Group title="Payment methods" help="The ways the Order App offers when a customer pays, if they are on.">
					{Object.entries(METHODS).map(([m, { label: name }]) => (
						<Row key={m} lead={<IconTile icon={METHOD_ICON[m]} />} title={name} sub={methodSub(m, ways)} onClick={() => setSheet(m)} />
					))}
				</Group>

				<Group title="Numbers" bare>
					<div className="flex items-center gap-2 rounded-xl bg-base-100 p-1.5 shadow-card">
						<button type="button" aria-label="Day before" onClick={() => setDay(shift(day, -1))} className="press grid size-10 place-items-center rounded-lg bg-base-200">
							<ChevronLeft size={18} aria-hidden />
						</button>
						<div className="flex-1 text-center leading-tight">
							<b className="block text-[15px]">{label}</b>
							<span className="text-[12.5px] text-muted">{format(parseISO(day), "EEE d MMM")}</span>
						</div>
						<button
							type="button"
							aria-label="Day after"
							disabled={day >= today}
							onClick={() => setDay(shift(day, 1))}
							className="press grid size-10 place-items-center rounded-lg bg-base-200 disabled:opacity-35">
							<ChevronRight size={18} aria-hidden />
						</button>
					</div>
					<div className="mt-1.5 overflow-hidden rounded-xl bg-base-100 shadow-card">
						<Row title="Orders placed" value={num(n?.placed)} />
						<Row title="Hands-free" sub="Placed with no one stepping in" value={n ? `${n.hands_free} of ${n.placed}` : "–"} />
					</div>
				</Group>

				<Group title="Feedback" help="Asked once, after a customer's first order, if it was hands-free.">
					<Row lead={<IconTile icon={ThumbsUp} />} title="Smooth" value={num(n?.feedback_up)} />
					<Row lead={<IconTile icon={ThumbsDown} />} title="Not smooth" value={num(n?.feedback_down)} />
				</Group>

			</div>
			<PlacesSheet open={sheet === "places"} onClose={() => setSheet(null)} />
			<PauseSheet open={sheet === "pause"} onClose={() => setSheet(null)} />
			<StampsSheet open={sheet === "stamps"} onClose={() => setSheet(null)} />
			<TicksSheet open={sheet === "ticks"} onClose={() => setSheet(null)} />
			<FeeButtonsSheet open={sheet === "fees"} onClose={() => setSheet(null)} />
			<ClockSheet open={sheet === "clock"} onClose={() => setSheet(null)} />
			<GreetingSheet
				open={sheet === "greeting"}
				greeting={settings?.greeting}
				saving={save.isPending}
				onClose={() => setSheet(null)}
				onSave={(greeting) => save.mutateAsync({ ...settings, greeting }).then(() => setSheet(null), () => {})}
			/>
			<FollowUpsSheet
				open={sheet === "followUps"}
				followUps={settings?.follow_ups}
				saving={save.isPending}
				onClose={() => setSheet(null)}
				onSave={(follow_ups) => save.mutateAsync({ ...settings, follow_ups }).then(() => setSheet(null), () => {})}
			/>
			<MethodSheet open={sheet in METHODS} method={sheet in METHODS ? sheet : "promptpay"} onClose={() => setSheet(null)} />
		</SettingsPage>
	);
};

export default PillowPage;
