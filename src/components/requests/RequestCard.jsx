import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bike, ClipboardList, Receipt } from "lucide-react";
import { MessengerTag } from "../ui/MessengerTag";
import { posAct } from "../../api/requests";
import { formatBaht } from "../../utils/money";
import { showToast } from "../../utils/toastUtils";
import { cardOf, placeOf } from "./requestLogic";

const STAGE = { act: "bg-secondary text-secondary-content", slip: "tag-slip", wait: "bg-info/25 text-info-content", done: "bg-base-300 text-base-content/70" };
const STAGE_TEXT = { act: "text-secondary-content", slip: "text-slip-content", wait: "text-info-content", done: "text-muted" };
const CHIP_TONE = { ok: "text-success-content", need: "text-warning-content", "": "text-base-content/60" };
const CHIP_ICON = { count: ClipboardList, bike: Bike, slip: Receipt };

export const StageTag = ({ tone, children }) => (
	<span className={`badge badge-sm gap-1 rounded-selector border-0 font-semibold ${STAGE[tone]}`}>{children}</span>
);

// What was ordered, short: up to three dishes and the place, else a count.
const dishesOf = (r) => {
	const lines = r.lines ?? [];
	if (lines.length > 3) return [`${lines.reduce((n, l) => n + l.quantity, 0)} items · ${placeOf(r)}`];
	return [lines.map((l) => (l.quantity > 1 ? `${l.quantity}× ${l.name}` : l.name)).join(", "), placeOf(r)];
};

// A request on the Order requests page, as a notification card (approved mockup B1, 2026-12-23).
export function RequestCard({ r, now, onOpen, onShort }) {
	const client = useQueryClient();
	const [busy, setBusy] = useState(false);
	const c = cardOf(r, now);
	const ended = c.section === "ended";
	const act = async (route) => {
		setBusy(true);
		try {
			await posAct(route, { draft: r.id });
		} catch (e) {
			if (e.code === "short") onShort(e.short);
			else if (e.code === "not_ready") onOpen();
			else showToast.error(e.code === "no_longer" ? "Already handled" : e.message);
		} finally {
			setBusy(false);
			client.invalidateQueries({ queryKey: ["requests"] });
		}
	};
	const [dishes, place] = dishesOf(r);
	return (
		<article className={`rounded-2xl bg-base-100 px-3 pb-2.5 pt-2.5 shadow-card ring-[0.5px] ring-black/5 ${ended ? "opacity-60" : ""}`}>
			<div className="flex items-center gap-[7px] text-[11.5px] font-semibold text-base-content/60">
				<MessengerTag size={20} className="rounded-[6px]" />
				<span className="truncate font-bold uppercase tracking-[0.02em] text-base-content">{r.messenger_name ?? "Customer"}</span>
				<span className="ml-auto shrink-0 font-medium">{c.when}</span>
			</div>
			<div className="mt-1.5 flex items-baseline gap-1.5 text-sm font-bold">
				{ended ? <StageTag tone="done">{c.stage}</StageTag> : <span className={STAGE_TEXT[c.tone]}>{c.stage}</span>}
				<span className="ml-auto text-[13px] tabular-nums">{formatBaht(r.quote?.total ?? 0)}</span>
			</div>
			<div className="mt-0.5 text-[13px] leading-[1.4] text-base-content/80">
				{dishes}
				{place && <br />}
				{place}
			</div>
			{c.chips.length > 0 && (
				<div className="mt-1.5 flex flex-wrap gap-x-2">
					{c.chips.map((ch) => {
						const Icon = CHIP_ICON[ch.icon];
						return (
							<span key={ch.text} className={`inline-flex items-center gap-[3px] text-[11px] font-semibold ${CHIP_TONE[ch.tone]}`}>
								<Icon className="size-[11px]" aria-hidden />
								{ch.text}
							</span>
						);
					})}
				</div>
			)}
			{!ended && (
				<div className="mt-[9px] grid grid-cols-2 gap-1.5">
					<button type="button" onClick={onOpen} className="press h-[30px] rounded-lg bg-black/[0.06] text-[12.5px] font-semibold">
						{c.secondary}
					</button>
					{c.primary && (
						<button
							type="button"
							disabled={busy || c.primary.off}
							onClick={() => (c.primary.open ? onOpen() : act(c.primary.route))}
							className={`press h-[30px] rounded-lg text-[12.5px] font-semibold disabled:opacity-45 ${
								c.primary.route === "remind" ? "bg-black/[0.06]" : "bg-primary text-primary-content"
							}`}>
							{busy ? <span className="loading loading-spinner loading-xs" aria-label="Working" /> : c.primary.label}
						</button>
					)}
				</div>
			)}
		</article>
	);
}
