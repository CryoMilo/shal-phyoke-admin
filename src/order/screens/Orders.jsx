import { useEffect } from "react";
import { Icon } from "../components/Icon";
import { oldName, reorderLines } from "../logic";

const SHOWN = 3;
// "2026-12-21T18:40" (Bangkok, from the database) → "21 Dec · 18:40".
const when = (at) => {
	const [d, time] = at.split("T");
	const [, m, day] = d.split("-");
	return `${Number(day)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} · ${time}`;
};

// My orders (Damian, 2026-12-23): this chat's last 20 orders, each with Order again.
export function Orders({ t, lang, history, items, byId, canOrder, onAgain }) {
	return (
		<main className="page past">
			<h1 className="h mm">{t("my_orders")}</h1>
			<p className="sub mm">{t(canOrder ? "my_orders_sub" : "my_orders_closed")}</p>
			{history.map((o) => {
				const out = new Set(reorderLines(o.lines, items, []).left);
				return (
					<section className="card" key={o.id}>
						<div className="top">
							<b className="num">{o.order_number}</b>
							<span className="tag mm">{t(o.fulfilment === "delivery" ? "deliver" : "pickup")}</span>
						</div>
						<div className="at num">{when(o.at)}</div>
						<ul>
							{o.lines.slice(0, SHOWN).map((l, i) => (
								<li key={i} className={out.has(l) ? "off" : ""}>
									<span className="q">{l.quantity}</span>
									<span className="mm nm">{oldName(l, byId, lang)}</span>
									{out.has(l) && <span className="mm out">{t("sold_out")}</span>}
								</li>
							))}
							{o.lines.length > SHOWN && <li className="more mm">{t("more_dishes", { n: o.lines.length - SHOWN })}</li>}
						</ul>
						<div className="ft">
							<span className="mm">{t("total")}</span>
							<b className="num">฿{Number(o.total)}</b>
							<button className="again mm" disabled={!canOrder || out.size === o.lines.length} onClick={() => onAgain(o)}>
								{t("order_again")}
								<Icon name="right" />
							</button>
						</div>
					</section>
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
