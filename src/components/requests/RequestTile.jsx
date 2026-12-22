import { Bell, Check, ClipboardList, Clock } from "lucide-react";
import { Badge } from "../ui/Badge";
import { formatBaht } from "../../utils/money";
import { initials, placeOf, stockPending, tileOf } from "./requestLogic";

const TILE = { act: "tile-act", slip: "tile-slip", wait: "tile-wait", done: "border-base-300 bg-base-200 shadow-none" };
const STAGE = { act: "bg-secondary text-secondary-content", slip: "tag-slip", wait: "bg-info/25 text-info-content", done: "bg-base-300 text-base-content/70" };

export const StageTag = ({ tone, children }) => (
	<span className={`badge badge-sm gap-1 rounded-selector border-0 font-semibold ${STAGE[tone]}`}>{children}</span>
);

// A request on the Order requests page: the delivery tile's shape, coloured by stage.
export function RequestTile({ r, now, onOpen }) {
	const t = tileOf(r, now);
	const pending = stockPending(r);
	return (
		<button type="button" onClick={onOpen} className={`press relative min-h-[168px] rounded-box border-2 px-2 py-3 text-center shadow-card ${TILE[t.tone]}`}>
			{t.reminded && (
				<span className="absolute left-2 top-2 grid size-[22px] place-items-center rounded-[7px] bg-secondary text-secondary-content" title="The customer asked the shop to hurry">
					<Bell className="size-3.5" aria-label="Reminded" />
				</span>
			)}
			<span className={`absolute right-2 top-2 font-mono text-[11px] font-semibold ${t.tone === "act" ? "text-secondary-content" : "text-muted"}`}>{t.minutes}m</span>
			<div
				className={`mx-auto my-1.5 grid size-12 place-items-center rounded-full text-lg font-black ${
					t.tone === "done" ? "bg-base-300 text-base-content/70" : r.fulfilment === "pickup" ? "bg-secondary text-secondary-content" : "bg-accent text-accent-content"
				}`}>
				{initials(r.messenger_name)}
			</div>
			<div className={`truncate text-[12.5px] font-bold ${t.tone === "done" ? "text-base-content/70" : ""}`}>{r.messenger_name ?? "Customer"}</div>
			<div className="mt-0.5 truncate text-[11px] text-muted">{placeOf(r)}</div>
			<div className="mt-2 flex flex-wrap justify-center gap-1">
				<StageTag tone={t.tone}>
					{t.tone === "wait" && <Clock className="size-3" aria-hidden />}
					{t.badge}
				</StageTag>
				{t.tone === "act" && pending && (
					<Badge className="gap-1">
						<ClipboardList className="size-3" aria-hidden />
						{r.count_with === "admin" ? "Count it" : "Staff counting"}
					</Badge>
				)}
				{t.tone === "act" && r.fee_needed && <Badge tone="warning">Fee needed</Badge>}
				{t.tone === "act" && !pending && !r.fee_needed && (
					<Badge tone="success" className="gap-1">
						<Check className="size-3" aria-hidden />
						No checks
					</Badge>
				)}
				{t.tone === "slip" && <Badge>{formatBaht(r.quote?.total ?? 0)}</Badge>}
			</div>
		</button>
	);
}
