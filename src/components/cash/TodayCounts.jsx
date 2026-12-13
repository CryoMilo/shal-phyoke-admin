import { useEffect, useState } from "react";
import { Lock, Undo2 } from "lucide-react";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { useTodaysCounts, useUndoCashCount } from "../../queries/cash";
import { formatBaht } from "../../utils/money";
import { formatBangkokTime } from "../../utils/dateUtils";
import { showToast } from "../../utils/toastUtils";

const UNDO_MS = 20 * 60_000;
const minutesLeft = (c, now) => Math.ceil((new Date(c.created_at).getTime() + UNDO_MS - now) / 60_000);

// Names from the order of the day: the first close is the morning's.
const named = (counts) => {
	const closes = counts.filter((c) => c.kind === "close").sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
	return counts.map((c) => ({
		...c,
		name: c.kind === "opening" ? "Opening" : closes[0]?.id === c.id ? "Morning close" : "Evening close",
	}));
};

// Today's counts for staff, newest first: what was counted, never what it should be. The latest can be
// undone for 20 minutes; onUndone(count) gets the undone count so its notes can be counted again.
export const TodayCounts = ({ onUndone }) => {
	const counts = named(useTodaysCounts().data ?? []);
	const undo = useUndoCashCount();
	const [asking, setAsking] = useState(null);
	const [now, setNow] = useState(Date.now);

	useEffect(() => {
		const t = setInterval(() => setNow(Date.now()), 15_000);
		return () => clearInterval(t);
	}, []);

	if (!counts.length) return null;
	const confirm = () =>
		undo.mutate(asking.id, {
			onSuccess: () => {
				onUndone(asking);
				setAsking(null);
			},
			onError: (e) => showToast.error(e?.message || "Couldn't undo the count"),
		});

	return (
		<section aria-label="Today's counts" className="mt-4 rounded-box bg-base-100 shadow-card">
			<h3 className="px-4 pb-1 pt-3 text-sm font-medium">Today's counts</h3>
			<ul>
				{counts.map((c) => {
					const left = c.can_undo ? minutesLeft(c, now) : 0;
					return (
						<li key={c.id} className="border-t border-base-200 px-4 py-3 first:border-t-0">
							<div className="flex items-center gap-3">
								<div className="min-w-0 flex-1">
									<div className="text-[15px] font-medium">{c.name}</div>
									<div className="text-[12.5px] text-muted">
										{c.created_by_name ?? "Staff"} · {formatBangkokTime(c.created_at)}
									</div>
								</div>
								<div className="text-right tabular-nums">
									<div className="text-[15px] font-semibold">{c.kind === "close" ? formatBaht(c.income) : "—"}</div>
									<div className="text-xs text-muted">bag {formatBaht(c.change_bag)}</div>
								</div>
							</div>
							{left > 0 && (
								<div className="mt-2 flex items-center justify-between gap-2">
									<span className="text-xs text-muted">You can undo for {left} more {left === 1 ? "minute" : "minutes"}</span>
									<Button size="sm" variant="outline" onClick={() => setAsking(c)}>
										<Undo2 className="size-4" aria-hidden />
										Undo
									</Button>
								</div>
							)}
						</li>
					);
				})}
			</ul>
			<p className="flex items-center gap-1.5 border-t border-base-200 px-4 py-2.5 text-[12.5px] text-muted">
				<Lock className="size-3.5" aria-hidden />
				Counted wrong earlier? Ask an admin to fix it.
			</p>
			<Sheet
				open={!!asking}
				onOpenChange={(o) => !o && setAsking(null)}
				title={asking ? `Undo the ${asking.name.replace(" close", "").toLowerCase()} count?` : ""}
				description={
					asking
						? `${asking.created_by_name ?? "This"}'s count from ${formatBangkokTime(asking.created_at)} is taken out and you count again.${
								asking.kind === "close" ? " Throw away the slip that printed; a new one prints when you save." : ""
							}`
						: ""
				}
				footer={
					<div className="flex flex-col gap-1">
						<Button block variant="danger" loading={undo.isPending} onClick={confirm}>
							Undo and count again
						</Button>
						<Button block variant="ghost" onClick={() => setAsking(null)}>
							Keep it
						</Button>
					</div>
				}>
				{asking && (
					<dl className="text-[15px]">
						{asking.kind === "close" && (
							<div className="flex justify-between py-1">
								<dt className="text-muted">Drawer</dt>
								<dd className="font-bold tabular-nums">{formatBaht(asking.income)}</dd>
							</div>
						)}
						<div className="flex justify-between py-1">
							<dt className="text-muted">Change bag</dt>
							<dd className="font-bold tabular-nums">{formatBaht(asking.change_bag)}</dd>
						</div>
					</dl>
				)}
			</Sheet>
		</section>
	);
};
