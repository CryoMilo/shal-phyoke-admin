import { useEffect } from "react";
import { Icon } from "../components/Icon";
import { oldName, reorderLines } from "../logic";
import { heroOf } from "../../track/hero";
import { useTrack } from "../../track/useTrack";

const SHOWN = 3;
// "2026-12-21T18:40" (Bangkok, from the database) → "21 Dec · 18:40".
const when = (at) => {
	const [d, time] = at.split("T");
	const [, m, day] = d.split("-");
	return `${Number(day)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} · ${time}`;
};

// The card both lists share; `off` marks lines that can't be ordered today, `band` is an ongoing order's status.
function OrderCard({ t, lang, o, byId, off, band, children }) {
	return (
		<section className={band ? "card on" : "card"}>
			{band}
			<div className="top">
				<b className="num">{o.order_number}</b>
				<span className="tag mm">{t(o.fulfilment === "delivery" ? "deliver" : "pickup")}</span>
			</div>
			<div className="at num">{when(o.at)}</div>
			<ul>
				{o.lines.slice(0, SHOWN).map((l, i) => (
					<li key={i} className={off?.has(l) ? "off" : ""}>
						<span className="q">{l.quantity}</span>
						<span className="mm nm">{oldName(l, byId, lang)}</span>
						{off?.has(l) && <span className="mm out">{t("sold_out")}</span>}
					</li>
				))}
				{o.lines.length > SHOWN && <li className="more mm">{t("more_dishes", { n: o.lines.length - SHOWN })}</li>}
			</ul>
			<div className="ft">
				<span className="mm">{t("total")}</span>
				<b className="num">฿{Number(o.total)}</b>
				{children}
			</div>
		</section>
	);
}

const TONES = { b: " p", g: " g", y: "" };
// Where an ongoing order is, read when the card shows and when the customer comes back.
function OngoingCard({ o, onOpen, onEnded, ...card }) {
	const { status, data } = useTrack(o.track_token);
	const live = status === "ok" && data.state === "open" && !data.delivered_at && ["pending", "ready", "out_for_delivery"].includes(data.status);
	const ended = status === "missing" || (status === "ok" && !live);
	useEffect(() => {
		if (ended) onEnded();
	}, [ended, onEnded]);
	const hero = live ? heroOf(data, card.lang) : null;
	const band = (
		<div className={`lst${hero ? TONES[hero.tone] : ""}`}>
			{/* Keeps its height while the status loads, or if it can't. */}
			<b>{hero?.title ?? "\u00a0"}</b>
			<span>{hero ? (hero.eta ?? hero.sub) : "\u00a0"}</span>
		</div>
	);
	return (
		<OrderCard {...card} o={o} band={band}>
			<button className="again mm" onClick={() => onOpen(o)}>
				{card.t("track")}
				<Icon name="right" />
			</button>
		</OrderCard>
	);
}

// My orders (Damian, 2026-12-23): this chat's last 20 orders, ongoing ones first (2026-12-24), past ones with Order again.
export function Orders({ t, lang, history, items, byId, canOrder, onAgain, onOpen, onEnded }) {
	const ongoing = history.filter((o) => o.track_token);
	const past = history.filter((o) => !o.track_token);
	const card = { t, lang, byId };
	return (
		<main className="page past">
			<h1 className="h mm">{t("my_orders")}</h1>
			{ongoing.length > 0 && <h2 className="gh2 mm">{t("ongoing")}</h2>}
			{ongoing.map((o) => (
				<OngoingCard key={o.id} {...card} o={o} onOpen={onOpen} onEnded={onEnded} />
			))}
			{ongoing.length > 0 && past.length > 0 && <h2 className="gh2 mm">{t("past_orders")}</h2>}
			{past.length > 0 && <p className="sub mm">{t(canOrder ? "my_orders_sub" : "my_orders_closed")}</p>}
			{past.map((o) => {
				const out = new Set(reorderLines(o.lines, items, []).left);
				return (
					<OrderCard key={o.id} {...card} o={o} off={out}>
						<button className="again mm" disabled={!canOrder || out.size === o.lines.length} onClick={() => onAgain(o)}>
							{t("order_again")}
							<Icon name="right" />
						</button>
					</OrderCard>
				);
			})}
		</main>
	);
}

// The cart already has dishes: replace them, add to them, or leave it.
export function AgainSheet({ t, count, order, onReplace, onAdd, onClose }) {
	useEffect(() => {
		const esc = (e) => e.key === "Escape" && onClose();
		document.addEventListener("keydown", esc);
		document.body.style.overflow = "hidden";
		return () => {
			document.removeEventListener("keydown", esc);
			document.body.style.overflow = "";
		};
	}, [onClose]);
	return (
		<>
			<div className="dim" onClick={onClose} />
			<div className="sh2 fit again-ask" role="dialog" aria-modal="true" aria-labelledby="again-title">
				<div className="body">
					<h2 id="again-title" className="mm">
						{t("again_has", { n: count })}
					</h2>
					<p className="mm">{t("again_which", { num: order.order_number })}</p>
					<button className="cta mm" onClick={onReplace}>
						{t("again_replace")}
						<Icon name="right" />
					</button>
					<button className="cta soft mm" onClick={onAdd}>
						{t("again_add")}
						<Icon name="plus" />
					</button>
					<button className="ghost no wide mm" onClick={onClose}>
						{t("cancel_order")}
					</button>
				</div>
			</div>
		</>
	);
}
