import { ticketRows } from "../logic";

// The order details drawn as the real kitchen ticket (print-bridge's layout), torn edges and all.
export function Ticket({ state }) {
	if (!state?.quote?.lines || !state.draft) return null;
	const t = ticketRows(state);
	return (
		<div className="tkw">
			<div className="tk" aria-label="Order details, printed like the shop ticket">
				<div className="tc">
					<b className="big">SHAL PHYOKE</b>
					<b>A Burmese Tea House</b>
				</div>
				<hr />
				{t.head.map(([l, r], i) => (
					<div className="tl" key={l}>
						{i === 0 ? <b>{l}</b> : <span>{l}</span>}
						{i === 0 ? <b>{r}</b> : <span>{r}</span>}
					</div>
				))}
				{t.address && <div>{t.address}</div>}
				<hr />
				<div className="tl">
					<b>Qty&nbsp; Item</b>
					<b>Total</b>
				</div>
				<hr />
				{t.items.map((it, i) => (
					<div className="ti" key={i}>
						<b>{it.qty}x</b>
						<div>
							<div className="tl">
								<span>{it.name}</span>
								<span className="num">{it.total}</span>
							</div>
							{it.extras && <div className="tx">{it.extras}</div>}
							{it.note && <div className="tn">{it.note}</div>}
						</div>
					</div>
				))}
				<hr />
				{t.totals.map(([l, r]) =>
					l === "TOTAL" ? (
						<div className="tl tt" key={l}>
							<b>{l}</b>
							<b className="num">{r}</b>
						</div>
					) : (
						<div className="tl" key={l}>
							<span>{l}</span>
							<span className="num">{r}</span>
						</div>
					),
				)}
				<hr />
				<div className="tc">
					<b className="big">{t.footer}</b>
				</div>
				<hr />
				<div className="tc">
					<span>Thank you! Please come again.</span>
				</div>
			</div>
		</div>
	);
}
