import { OrderStatus } from "../../track/OrderStatus";
import { useTrack } from "../../track/useTrack";

// An ongoing order inside the app: the status link's page (Damian, 2026-12-24).
export function Live({ t, lang, order }) {
	const track = useTrack(order.token);
	return (
		<main className="page ostat">
			<div className="lhead">
				<b className="num">{order.order_number}</b>
				<span className="tag mm">{t(order.fulfilment === "delivery" ? "deliver" : "pickup")}</span>
			</div>
			<OrderStatus lang={lang} track={track} />
		</main>
	);
}
