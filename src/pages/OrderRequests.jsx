import { useEffect, useState } from "react";
import { useOrderRequests } from "../queries/requests";
import { RequestTile } from "../components/requests/RequestTile";
import { RequestSheet } from "../components/requests/RequestSheet";
import { ErrorState } from "../components/ui/ErrorState";

// Admins only: app orders from the order page, live, newest first. Tap a tile for its sheet.
const OrderRequests = () => {
	const { data: list = [], isLoading, error, refetch } = useOrderRequests();
	const [openId, setOpenId] = useState(null);
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		const id = setInterval(() => setNow(new Date()), 30_000);
		return () => clearInterval(id);
	}, []);
	const open = list.find((r) => r.id === openId) ?? null;

	if (error) return <ErrorState message={error.message} onRetry={refetch} />;
	return (
		<div className="px-4 pb-20 pt-3.5">
			{isLoading ? (
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
					{[0, 1].map((i) => (
						<div key={i} className="skeleton h-[168px] rounded-box" />
					))}
				</div>
			) : list.length ? (
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
					{list.map((r) => (
						<RequestTile key={r.id} r={r} now={now} onOpen={() => setOpenId(r.id)} />
					))}
				</div>
			) : (
				<p className="py-16 text-center text-sm text-muted">App orders waiting for you show up here.</p>
			)}
			<RequestSheet r={open} onClose={() => setOpenId(null)} />
		</div>
	);
};

export default OrderRequests;
