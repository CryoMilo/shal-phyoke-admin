import { useNavigate } from "@tanstack/react-router";
import { Bell, CalendarOff, Clock, Laptop, MessageSquare, Printer, QrCode, Ruler, ShieldCheck, Smartphone } from "lucide-react";
import { useClosedDays, useSaveStaffAccess, useScheduled, useStaffAccess, useTelegramSettings } from "../queries/settings";
import { useAccounts } from "../queries/accounts";
import { useShopDevice } from "../queries/shopDevice";
import { deviceLine } from "../components/settings/shopDevice";
import { usePillow, useSavePillow } from "../queries/pillow";
import { DEFAULT_OPENING_DAYS } from "../constants";
import { TEMPLATES, isOn } from "../../supabase/functions/telegram/templates.ts";
import { Group, IconTile, Row, Switch, Tag } from "../components/settings/parts";
import pillowFace from "../assets/bots/pillow.png";
import { splitScheduled, when } from "../utils/scheduled";
import { rangeLabel } from "../utils/closedDays";

// Monday first, as the shop's week reads; values are JS days (0 = Sunday).
const DAYS = [
	["M", 1, "Monday"],
	["T", 2, "Tuesday"],
	["W", 3, "Wednesday"],
	["T", 4, "Thursday"],
	["F", 5, "Friday"],
	["S", 6, "Saturday"],
	["S", 0, "Sunday"],
];
const MODULES = { pos: "POS", menu: "Menu", print: "Shop laptop" };

// Settings (admins): short and scannable. Opening days save on tap; everything with more to it opens its own page.
const Settings = () => {
	const go = useNavigate();
	const { data: access, isPending: accessLoading } = useStaffAccess();
	const saveAccess = useSaveStaffAccess();
	const { data: accounts = [] } = useAccounts();
	const { data: telegram = {} } = useTelegramSettings();
	const { data: scheduled = [] } = useScheduled();
	const { data: [closed] = [] } = useClosedDays(); // the next one
	const { data: pillow } = usePillow();
	const { data: device } = useShopDevice({ every: 30_000 });
	const line = deviceLine(device);
	const markSeen = useSavePillow({ quiet: true });
	const openPillow = () => {
		if (pillow && !pillow.seen) markSeen.mutateAsync({ ...pillow, seen: true }).catch(() => {});
		go({ to: "/settings/pillow" });
	};

	const days = access?.openingDays ?? DEFAULT_OPENING_DAYS;
	const put = (patch) => saveAccess.mutateAsync(patch).catch(() => {}); // the shared mutation error toast already told the user
	const toggleDay = (d) => put({ openingDays: days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort() });
	const autoPrint = access?.autoPrintKitchenTicket;

	const devices = accounts.filter((a) => a.kind === "device");
	const modules = [...new Set(devices.flatMap((a) => a.allowed_modules ?? []))].map((m) => MODULES[m] ?? m);
	const on = TEMPLATES.filter((t) => isOn(t.key, telegram)).length;
	const { waiting } = splitScheduled(scheduled);

	return (
		<div className="mx-auto max-w-xl pb-10">
			<h1 className="mb-1 hidden text-2xl font-semibold lg:block">Settings</h1>
			<Group title="Shop">
				<Row title="Opening days" sub="Payslips and overheads count these days" />
				<div role="group" aria-label="Opening days" className="flex gap-1.5 px-4 pb-3">
					{DAYS.map(([letter, d, name]) => (
						<button
							key={d}
							type="button"
							aria-pressed={days.includes(d)}
							aria-label={name}
							disabled={accessLoading || saveAccess.isPending}
							onClick={() => toggleDay(d)}
							className={`press grid h-10 flex-1 place-items-center rounded-lg text-sm font-medium transition-colors disabled:cursor-wait ${
								days.includes(d) ? "bg-primary text-primary-content" : "bg-base-200 text-muted"
							}`}>
							{letter}
						</button>
					))}
				</div>
				<Row
					lead={<IconTile icon={CalendarOff} />}
					title="Closed days"
					sub={closed ? `${rangeLabel(closed.from_day, closed.to_day)}${closed.why ? `, ${closed.why}` : ""}` : "Holidays and other days off"}
					onClick={() => go({ to: "/settings/closed-days" })}
				/>
				<Row
					lead={<IconTile icon={Printer} />}
					title="Auto print kitchen tickets"
					sub={autoPrint === false ? "Off: tap Print on every order" : "New orders and paid requests"}
					end={
						<Switch
							label="Auto print kitchen tickets"
							on={autoPrint ?? false}
							disabled={autoPrint === undefined || saveAccess.isPending}
							onChange={(on) => put({ autoPrintKitchenTicket: on })}
						/>
					}
				/>
				<Row
					lead={<IconTile icon={Laptop} />}
					title="Shop device"
					sub={line.bad ? <span className="text-error-content">{line.text}</span> : line.text}
					onClick={() => go({ to: "/settings/shop-device" })}
				/>
			</Group>
			<Group title="Access">
				<Row
					lead={<IconTile icon={Smartphone} />}
					title="Device accounts"
					sub={`${devices.length} ${devices.length === 1 ? "account" : "accounts"}${modules.length ? ` · ${modules.join(", ")}` : ""}`}
					onClick={() => go({ to: "/settings/devices" })}
				/>
				<Row
					lead={<IconTile icon={ShieldCheck} />}
					title="Pages each role sees"
					sub={access ? `Admin ${access.permissions.admin.length} pages · Staff ${access.permissions.staff.length} pages` : " "}
					onClick={() => go({ to: "/settings/access" })}
				/>
				<Row lead={<IconTile icon={QrCode} />} title="Staff check-in" sub="Shop location, QR code, phones" onClick={() => go({ to: "/settings/check-in" })} />
			</Group>
			<Group title="Procurement">
				<Row lead={<IconTile icon={Ruler} />} title="Units" sub="What items are counted and bought in" onClick={() => go({ to: "/settings/units" })} />
			</Group>
			<Group title="Deliveries">
				<Row lead={<IconTile icon={MessageSquare} />} title="Dispatch message" sub="Pickup directions, drop off, call" onClick={() => go({ to: "/settings/dispatch" })} />
			</Group>
			<Group title="Telegram">
				<Row
					lead={<IconTile icon={Bell} />}
					title="Bot alerts"
					sub={`${on} of ${TEMPLATES.length} on · wording and timings`}
					onClick={() => go({ to: "/settings/alerts" })}
				/>
				<Row
					lead={<IconTile icon={Clock} />}
					title="Scheduled messages"
					sub={waiting.length ? `${waiting.length} waiting · next ${when(waiting[0].send_at).replace(" · ", ", ")}` : "Nothing waiting"}
					onClick={() => go({ to: "/settings/scheduled" })}
				/>
			</Group>
			<Group title="Messenger">
				<Row
					lead={<img src={pillowFace} alt="" className="size-[30px] shrink-0 rounded-full object-cover" />}
					title={
						<>
							{pillow && !pillow.seen && <Tag isNew>New</Tag>}
							Pillow
						</>
					}
					sub="Answers Messenger orders"
					value={pillow ? (pillow.enabled ? "On" : "Off") : null}
					onClick={openPillow}
				/>
			</Group>
		</div>
	);
};

export default Settings;
