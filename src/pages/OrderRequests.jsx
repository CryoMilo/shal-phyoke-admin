import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { TopBarAction } from "../components/shell/TopBarAction";
import { useOrderRequests } from "../queries/requests";
import { RequestCard } from "../components/requests/RequestCard";
import { RequestSheet, ShortSheet } from "../components/requests/RequestSheet";
import { cardOf } from "../components/requests/requestLogic";
import { MessengerTag } from "../components/ui/MessengerTag";
import { ErrorState } from "../components/ui/ErrorState";

const SECTIONS = [
	["move", "Your move"],
	["customer", "With the customer"],
	["ended", null], // done or cancelled: greyed for 2 minutes, then gone (the list drops them)
];

const SectionHead = ({ title, n }) => (
	<h2 className="mx-0.5 mb-2 mt-3.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.06em] text-base-content/70">
		{title}
		<span className="rounded-md bg-base-300 px-1.5 text-[11px] tracking-normal">{n}</span>
	</h2>
);

// Admins only: app orders from Pillow, live, as notification cards in "Your move" and "With the customer" (approved mockup B1/B2, 2026-12-23).
const OrderRequests = () => {
	const { data: list = [], isLoading, error, refetch } = useOrderRequests();
	const [openId, setOpenId] = useState(null);
	const [short, setShort] = useState(null); // Approve found too few: { r, items }
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		// Each second: the staff count clock on a card runs in seconds.
		const id = setInterval(() => setNow(new Date()), 1_000);
		return () => clearInterval(id);
	}, []);
	const open = list.find((r) => r.id === openId) ?? null;

	if (error) return <ErrorState message={error.message} onRetry={refetch} />;
	if (isLoading)
		return (
			<div className="mx-auto max-w-5xl space-y-2 px-3 pb-20 pt-6">
				{[0, 1].map((i) => (
					<div key={i} className="skeleton h-[150px] rounded-2xl" />
				))}
			</div>
		);
	return (
		<div className="mx-auto max-w-5xl px-3 pb-20 pt-0.5">
			{/* The order page's Home: banners and category cards (mockup H1). In the phone top bar, else top right. */}
			<div className="flex justify-end">
				<TopBarAction>
					<Link to="/order-requests/home" aria-label="App home settings" className="press grid size-11 place-items-center rounded-xl text-base-content/70 hover:bg-base-300/60">
						<Settings className="size-5" aria-hidden />
					</Link>
				</TopBarAction>
			</div>
			{list.length ? (
				SECTIONS.map(([key, title]) => {
					const rows = list.filter((r) => cardOf(r, now).section === key);
					if (!rows.length) return null;
					return (
						<section key={key} className={title ? "" : "mt-3.5"}>
							{title && <SectionHead title={title} n={rows.length} />}
							<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
								{rows.map((r) => (
									<RequestCard key={r.id} r={r} now={now} onOpen={() => setOpenId(r.id)} onShort={(items) => setShort({ r, items })} />
								))}
							</div>
						</section>
					);
				})
			) : (
				<div className="px-5 py-[60px] text-center text-sm text-muted">
					<div className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-base-100 shadow-card">
						<MessengerTag size={42} className="!bg-transparent !text-[#0a7cff]" />
					</div>
					<b className="mb-1 block text-[15px] text-base-content">No app orders right now</b>
					New ones from Pillow show up here with a sound.
				</div>
			)}
			<RequestSheet r={open} onClose={() => setOpenId(null)} />
			{short && <ShortSheet {...short} onClose={() => setShort(null)} />}
		</div>
	);
};

export default OrderRequests;
