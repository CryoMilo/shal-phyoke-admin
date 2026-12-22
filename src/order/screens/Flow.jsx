import { useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { Ticket } from "../components/Ticket";
import { StampCard } from "../components/StampCard";
import { addCap, dishName, overStock, holdLine, myDigits, newStamps, payLeft } from "../logic";

const Progress = ({ at }) => (
	<div className="progress" aria-hidden="true">
		{[1, 2, 3, 4].map((i) => (
			<i key={i} className={i <= at ? "on" : ""} />
		))}
	</div>
);
const lineSub = (l, byId, lang) =>
	[...(l.choices ?? []).map((c) => byId[c.menu_item_id]), ...(l.extras ?? []).map((x) => byId[x.menu_item_id])]
		.filter(Boolean)
		.map((x) => dishName(x, lang))
		.join(" · ");

export function Cart({ t, lang, cart, byId, gone, over, stamps, coupon, busy, block, onCoupon, onRemove, onSetQty, onContinue }) {
	const live = cart.filter((l) => !gone.includes(l.key));
	const food = live.reduce((s, l) => s + l.unit * l.quantity, 0);
	const off = coupon ? Math.min(Number(stamps?.value ?? 69), food) : 0;
	const goneNames = cart.filter((l) => gone.includes(l.key)).map((l) => dishName(byId[l.menu_item_id] ?? { name_burmese: "?" }, lang));
	const blocked = goneNames.length > 0 || overStock(over) || !live.length;
	return (
		<main className="page">
			<Progress at={1} />
			<h1 className="h">{t("cart")}</h1>
			{goneNames.length > 0 && (
				<div className="gonebox" role="alert">
					<Icon name="alert" />
					<span className="mm">{t("gone", { names: goneNames.join(", ") })}</span>
				</div>
			)}
			{cart.length === 0 ? (
				<p className="mm" style={{ marginTop: 18, color: "#6d6252", fontWeight: 600 }}>
					{t("empty_cart")}
				</p>
			) : (
				<div className="card">
					{cart.map((l) => {
						const item = byId[l.menu_item_id] ?? { name_burmese: "?" };
						const max = over[l.key];
						return (
							<div key={l.key} className={`line${gone.includes(l.key) ? " gone" : ""}`}>
								<div>
									<div className="mmn">{dishName(item, lang)}</div>
									{(lineSub(l, byId, lang) || l.note) && (
										<div className="sub">
											{lineSub(l, byId, lang)}
											{l.note && (
												<>
													{lineSub(l, byId, lang) && <br />}“{l.note}”
												</>
											)}
										</div>
									)}
									{max != null && (
										<>
											<div className="sub mm" style={{ color: "#8a3d0c", fontWeight: 700 }}>
												{t("over", { name: dishName(item, lang), n: max })}
											</div>
											{max > 0 && (
												<button className="fix mm" onClick={() => onSetQty(l.key, max)}>
													{t("set_to", { n: max })}
												</button>
											)}
										</>
									)}
								</div>
								<span className="p num">฿{l.unit * l.quantity}</span>
								<button className="rm" onClick={() => onRemove(l.key)} aria-label={t("remove")}>
									<Icon name="x" />
								</button>
								{/* − and + on each line (Damian, 2026-12-22); the X removes it. */}
								<div className="qs">
									<button onClick={() => onSetQty(l.key, l.quantity - 1)} disabled={l.quantity <= 1} aria-label="−">
										<Icon name="minus" />
									</button>
									<b className="num" aria-live="polite">
										{l.quantity}
									</b>
									<button onClick={() => onSetQty(l.key, l.quantity + 1)} disabled={addCap(item, cart) < 1} aria-label="+">
										<Icon name="plus" />
									</button>
								</div>
							</div>
						);
					})}
				</div>
			)}
			{stamps?.coupons > 0 && live.length > 0 && (
				<button className="coupon mm" aria-pressed={coupon} onClick={() => onCoupon(!coupon)}>
					<Icon name="ticket" />
					{coupon ? t("coupon_on") : t("use_coupon", { v: stamps.value })}
					{coupon && <Icon name="check" style={{ marginLeft: "auto" }} />}
				</button>
			)}
			<div className="card">
				<div className="tot">
					<span className="mm">{t("food")}</span>
					<span className="num">฿{food}</span>
				</div>
				{off > 0 && (
					<div className="tot">
						<span className="mm">{t("discount")}</span>
						<span className="num">−฿{off}</span>
					</div>
				)}
				<div className="tot">
					<span className="mm">{t("delivery")}</span>
					<span className="mm">{t("next_step")}</span>
				</div>
				<div className="tot big">
					<span className="mm">{t("total")}</span>
					<span className="num">฿{food - off}</span>
				</div>
			</div>
			<div className="btmcta">
				{block && <p className="waitline mm">{t(block)}</p>}
				<button className={`cta${busy ? " busy" : ""}`} disabled={blocked || busy || !!block} onClick={onContinue}>
					<span className="mm">{t("continue")}</span>
					{!blocked && !block && <Icon name="right" />}
				</button>
			</div>
		</main>
	);
}

export function Place({ t, state, menu, food, busy, onPlace }) {
	const d = state?.draft ?? {};
	const saved = state?.saved_place?.address ? state.saved_place : null;
	const places = menu.places ?? [];
	const [mode, setMode] = useState(d.fulfilment ?? "delivery");
	const [where, setWhere] = useState(saved ? "saved" : places.length ? `near:${places[0].place}` : "new");
	const [room, setRoom] = useState("");
	const [address, setAddress] = useState("");
	const [phone, setPhone] = useState(saved?.phone ?? d.phone ?? "");
	const [tried, setTried] = useState(false);
	const near = where.startsWith("near:") ? places.find((p) => `near:${p.place}` === where) : saved && where === "saved" ? places.find((p) => p.place === saved.address) : null;
	const needPhone = mode === "delivery" && !near;
	const phoneOk = /^[+\d][\d\s-]{7,18}$/.test(phone.trim());
	const fee = mode === "pickup" ? 0 : near ? Number(near.fee) : null;
	const ready = mode === "pickup" || ((where !== "new" || address.trim()) && (!needPhone || phoneOk));
	const go = () => {
		setTried(true);
		if (!ready) return;
		if (mode === "pickup") return onPlace({ fulfilment: "pickup" });
		if (near) return onPlace({ fulfilment: "delivery", nearby: near.place, room: where === "saved" ? "" : room, phone: phone.trim() || null });
		onPlace({ fulfilment: "delivery", address: where === "saved" ? saved.address : address, phone: phone.trim() });
	};
	return (
		<main className="page">
			<Progress at={2} />
			<h1 className="h">{t("where")}</h1>
			<div className="seg" role="radiogroup">
				<button role="radio" aria-checked={mode === "delivery"} className="mm" onClick={() => setMode("delivery")}>
					{t("deliver")}
				</button>
				<button role="radio" aria-checked={mode === "pickup"} className="mm" onClick={() => setMode("pickup")}>
					{t("pickup")}
				</button>
			</div>
			{mode === "pickup" ? (
				<div className="place" style={{ marginTop: 16 }}>
					<span className="ic">
						<Icon name="store" />
					</span>
					<div>
						<div className="mmn">Shal Phyoke</div>
						<div className="sub mm">{t("pickup_note")}</div>
					</div>
				</div>
			) : (
				<div role="radiogroup">
					{saved && (
						<>
							<div className="lbl">{t("saved")}</div>
							<button className="place" role="radio" aria-checked={where === "saved"} onClick={() => setWhere("saved")}>
								<span className="ic">
									<Icon name="home" />
								</span>
								<div>
									<div className="mmn">{saved.address}</div>
									{saved.phone && <div className="sub num">{saved.phone}</div>}
								</div>
								<span className="fee mm">{places.find((p) => p.place === saved.address) ? `฿${places.find((p) => p.place === saved.address).fee}` : t("admin_fee")}</span>
							</button>
						</>
					)}
					{places.length > 0 && (
						<>
							<div className="lbl">{t("nearby")}</div>
							<div className="presets">
								{places.map((p) => (
									<button key={p.place} role="radio" aria-checked={where === `near:${p.place}`} onClick={() => setWhere(`near:${p.place}`)}>
										{p.place}
										<b className="num">฿{p.fee}</b>
									</button>
								))}
							</div>
							{where.startsWith("near:") && <input className="input" value={room} maxLength={60} placeholder={t("room_ph")} onChange={(e) => setRoom(e.target.value)} aria-label={t("room_ph")} />}
						</>
					)}
					<div className="lbl">{t("new_place")}</div>
					<button className="place" role="radio" aria-checked={where === "new"} onClick={() => setWhere("new")}>
						<span className="ic">
							<Icon name="pin" />
						</span>
						<div>
							<div className="mmn mm">{t("new_place")}</div>
							<div className="sub mm">{t("admin_fee")}</div>
						</div>
					</button>
					{where === "new" && (
						<textarea
							className={`input${tried && !address.trim() ? " bad" : ""}`}
							value={address}
							maxLength={300}
							placeholder={t("address_ph")}
							onChange={(e) => setAddress(e.target.value)}
							aria-label={t("address_ph")}
						/>
					)}
					{needPhone && (
						<>
							<div className="lbl">{t("phone")}</div>
							<input
								className={`input num${tried && !phoneOk ? " bad" : ""}`}
								type="tel"
								inputMode="tel"
								autoComplete="tel"
								value={phone}
								placeholder={t("phone_ph")}
								onChange={(e) => setPhone(e.target.value)}
								aria-label={t("phone")}
							/>
							{tried && !phoneOk && <p className="err mm">{t("phone_need")}</p>}
						</>
					)}
				</div>
			)}
			<div className="btmcta">
				<button className={`cta${busy ? " busy" : ""}`} disabled={busy} onClick={go}>
					<span className="mm">{t("request_order")}</span>
					<span className="num">
						{fee == null ? `฿${food}+` : `฿${food + fee}`} <Icon name="right" style={{ verticalAlign: -5 }} />
					</span>
				</button>
			</div>
		</main>
	);
}

const Ripple = ({ icon }) => (
	<div className="rip" aria-hidden="true">
		<i />
		<i />
		<i />
		<div className="core">
			<Icon name={icon} />
		</div>
	</div>
);
const Check = ({ done, text }) => (
	<div className="line">
		{done ? (
			<span className="tick">
				<Icon name="check" />
			</span>
		) : (
			<span className="spin" />
		)}
		<div className="mmn mm">{text}</div>
	</div>
);

export function Waiting({ t, lang, state, now, requestSent, onRequest, onBrowse }) {
	const d = state.draft;
	const hold = holdLine(state, now, lang);
	return (
		<main className="wait" aria-live="polite">
			<Ripple icon="bag" />
			<h1 className="h" style={{ marginTop: 8 }}>
				{t("waiting_title")}
			</h1>
			<div className="card waitlist">
				<Check done={d.stock_done === true} text={t("waiting_stock")} />
				{d.fulfilment === "delivery" && <Check done={d.fee_done === true} text={t("waiting_fee")} />}
			</div>
			{hold && (
				<div className="hold mm" style={{ width: "100%", textAlign: "left" }}>
					<Icon name="clock" />
					{hold}
				</div>
			)}
			{d.notes && (
				<div className="card waitnote mm">
					{t("request_sent")}
					{"\n"}
					{d.notes}
				</div>
			)}
			{/* The order is locked once sent; a special request can still be added, once (Damian, 2026-12-22). */}
			<div className="rgrp">
				{!requestSent && (
					<button className="ghost mm" onClick={onRequest}>
						<Icon name="pen" />
						{t("add_request")}
					</button>
				)}
				<button className="ghost mm" onClick={onBrowse}>
					{t("wait_menu")}
				</button>
			</div>
		</main>
	);
}

// The shop clock's 10-minute question, over the wait: cancel, or give the shop 5 more minutes (once).
export function AskCancel({ t, busy, onCancel, onWait }) {
	return (
		<>
			<div className="scrim" />
			<div className="ask" role="dialog" aria-modal="true" aria-labelledby="ask-h">
				<div className="grab" />
				<h2 id="ask-h" className="mm">
					{t("ask_cancel")}
				</h2>
				<p className="mm">{t("ask_cancel_sub")}</p>
				<div className="rgrp">
					<button className="ghost no mm" disabled={busy} onClick={onCancel}>
						{t("cancel_order")}
					</button>
					<button className="cta mm" disabled={busy} onClick={onWait}>
						{t("wait_more")}
					</button>
				</div>
			</div>
		</>
	);
}

// No slip within 30 minutes of approval (2026-12-22).
export function Lapsed({ t, onMenu }) {
	return (
		<main className="wait" aria-live="polite">
			<div className="rip">
				<div className="core lapsed">
					<Icon name="hour" />
				</div>
			</div>
			<h1 className="h" style={{ marginTop: 8 }}>
				{t("lapsed")}
			</h1>
			<div className="rgrp" style={{ justifyContent: "center" }}>
				<button className="cta mm" style={{ flex: "none", padding: "0 28px", justifyContent: "center" }} onClick={onMenu}>
					{t("lapsed_menu")}
				</button>
			</div>
		</main>
	);
}

export function Confirming({ t, canRemind, busy, onBrowse, onRemind }) {
	return (
		<main className="wait" aria-live="polite">
			<Ripple icon="clock" />
			<h1 className="h" style={{ marginTop: 8 }}>
				{t("confirm_title")}
			</h1>
			<p className="mm" style={{ margin: "4px 0 0", fontSize: 13.5, fontWeight: 600, color: "#4a4237" }}>
				{t("confirm_sub")}
			</p>
			{/* After 3 minutes the customer can nudge the shop; Pillow re-sends the slip check to Telegram. */}
			{canRemind && (
				<button className="remind mm" disabled={busy} onClick={onRemind}>
					<Icon name="alert" />
					{t("remind")}
				</button>
			)}
			<button className="ghost mm" onClick={onBrowse}>
				{t("browse_while")} <Icon name="right" />
			</button>
		</main>
	);
}

export function Pay({ t, lang, state, now, busy, onSlip, onKpay, onCancel }) {
	const d = state.draft;
	const ways = (state.ways ?? []).filter((w) => w.method !== "kpay");
	const methods = [...new Set(ways.map((w) => w.method))];
	const [method, setMethod] = useState(methods[0] ?? "promptpay");
	const [copied, setCopied] = useState(false);
	const file = useRef(null);
	const options = ways.filter((w) => w.method === method);
	const w = options.find((x) => x.kind === "qr" && x.qr_url) ?? options.find((x) => x.is_default) ?? options[0];
	const kpay = (state.ways ?? []).some((x) => x.method === "kpay");
	const left = payLeft(d, now);
	const label = { promptpay: "PromptPay", truemoney: "TrueMoney" };
	return (
		<main className="page">
			<Progress at={3} />
			<h1 className="h">{t("pay")}</h1>
			{methods.length > 1 && (
				<div className="seg" role="radiogroup">
					{methods.map((m) => (
						<button key={m} role="radio" aria-checked={m === method} onClick={() => setMethod(m)}>
							{label[m] ?? m}
						</button>
					))}
				</div>
			)}
			{w?.qr_url ? (
				<div className="qr">
					<img src={w.qr_url} alt={`${label[w.method] ?? w.method} QR`} />
				</div>
			) : w?.number ? (
				<div className="acct">
					<div className="mm" style={{ fontSize: 13, fontWeight: 600, color: "#4a4237" }}>
						{[w.bank, w.name].filter(Boolean).join(" · ")}
					</div>
					<b className="num">{w.number}</b>
					<button
						onClick={() => {
							navigator.clipboard?.writeText(w.number.replace(/[\s-]/g, ""));
							setCopied(true);
						}}>
						{copied ? t("copied") : t("copy")}
					</button>
				</div>
			) : null}
			<div className="amt">
				<b className="num">฿{Number(state.quote?.total ?? 0)}</b>
			</div>
			{left != null && (
				<div className="hold mm">
					<Icon name="clock" />
					{t("pay_left", { n: lang === "my" ? myDigits(left) : left })}
				</div>
			)}
			<input
				ref={file}
				type="file"
				accept="image/jpeg,image/png,image/webp,image/heic"
				hidden
				onChange={(e) => e.target.files?.[0] && onSlip(e.target.files[0], method)}
			/>
			<button className="upload" disabled={busy} onClick={() => file.current?.click()}>
				<Icon name="up" style={{ width: 28, height: 28 }} />
				<span className="mm">{busy ? t("uploading") : t("upload")}</span>
			</button>
			{kpay && (
				<button className="alt" disabled={busy} onClick={onKpay}>
					<Icon name="chat" />
					<span className="mm">
						{t("kpay")}
						<small>{t("kpay_sub")}</small>
					</span>
					<Icon name="right" style={{ marginLeft: "auto" }} />
				</button>
			)}
			<div className="rgrp" style={{ marginTop: 8 }}>
				<button className="ghost no mm" disabled={busy} onClick={onCancel}>
					{t("cancel_order")}
				</button>
			</div>
			{/* Damian: a clear warning between paying and the ticket. */}
			<div className="warn mm" role="note">
				<Icon name="alert" />
				{t("check_first")}
			</div>
			<Ticket state={state} />
		</main>
	);
}

export function Request({ t, lang, state, busy, sendLabel, onSend }) {
	const ticks = state?.ticks ?? [];
	const usual = state?.usual_notes ?? [];
	const [on, setOn] = useState([]);
	const [chips, setChips] = useState([]);
	const [text, setText] = useState("");
	const flip = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
	return (
		<main className="page">
			<Progress at={4} />
			<h1 className="h">{t("request")}</h1>
			{ticks.length > 0 && (
				<div className="card" style={{ padding: "4px 14px" }}>
					{ticks.map((k) => (
						<button key={k.key} className="ch" role="checkbox" aria-checked={on.includes(k.key)} onClick={() => flip(on, setOn, k.key)}>
							<span className="box" />
							<span className="mmn">{k[lang] ?? k.my}</span>
						</button>
					))}
				</div>
			)}
			{usual.length > 0 && (
				<>
					<div className="lbl">{t("usual")}</div>
					<div className="chips">
						{usual.map((u) => (
							<button key={u} className="mm" aria-pressed={chips.includes(u)} onClick={() => flip(chips, setChips, u)}>
								{chips.includes(u) && <Icon name="check" style={{ width: 14, height: 14 }} />}
								{u}
							</button>
						))}
					</div>
				</>
			)}
			<div className="lbl">{t("anything")}</div>
			<textarea className="input" value={text} maxLength={200} placeholder={t("note_ph")} onChange={(e) => setText(e.target.value)} aria-label={t("anything")} />
			<div className="btmcta">
				<button className={`cta${busy ? " busy" : ""}`} disabled={busy} onClick={() => onSend({ ticks: on, usual: chips, text })}>
					<span className="mm">{sendLabel ?? t("send")}</span>
					<Icon name="right" />
				</button>
			</div>
		</main>
	);
}

export function Placed({ t, state, trackUrl, onMenu }) {
	const d = state.draft;
	const q = state.quote ?? {};
	return (
		<main className="done">
			<div className="seal2">
				<Icon name="check" />
			</div>
			<h1 className="h">{t("placed")}</h1>
			<div className="sub mm">{t("placed_sub")}</div>
			<StampCard t={t} stamps={state.stamps} fresh={newStamps(state.stamps ?? { card: 0 }, q.subtotal ?? 0)} live />
			<div className="card">
				<div className="line">
					<span className="q">#</span>
					<div>
						<div className="mmn num">{t("order_line", { no: d.order_number ?? "" })}</div>
						<div className="sub num mm">{t("order_sub", { n: (q.lines ?? []).reduce((s, l) => s + l.quantity, 0), t: Number(q.total ?? 0) })}</div>
					</div>
				</div>
			</div>
			{d.track_token && (
				<a className="track" href={`${trackUrl}/track/${d.track_token}`}>
					<Icon name="bag" />
					<span className="mm">{t("track")}</span>
				</a>
			)}
			<button className="ghost mm" onClick={onMenu}>
				{t("back_menu")} <Icon name="right" />
			</button>
		</main>
	);
}

export function Coupons({ t, stamps }) {
	const per = stamps?.per ?? 10;
	return (
		<main className="page">
			<h1 className="h">{t("coupons")}</h1>
			<div style={{ display: "flex", justifyContent: "center", padding: "6px 0 40px" }}>
				<StampCard t={t} stamps={stamps} />
			</div>
			{stamps?.coupons > 0 ? (
				Array.from({ length: stamps.coupons }, (_, i) => (
					<div className="cp" key={i}>
						<div className="v num">฿{stamps.value}</div>
						<div className="b">
							<strong className="mm">{t("coupon_card", { v: stamps.value })}</strong>
							<span className="mm">{t("coupon_rule")}</span>
						</div>
					</div>
				))
			) : (
				<p className="card mm" style={{ fontSize: 13.5, fontWeight: 600 }}>
					{t("coupons_none", { left: per - (stamps?.card ?? 0) })}
				</p>
			)}
			{stamps?.used > 0 && (
				<p className="mm" style={{ fontSize: 12.5, color: "#6d6252", fontWeight: 600, textAlign: "center", marginTop: 14 }}>
					{t("coupons_used", { n: stamps.used })}
				</p>
			)}
		</main>
	);
}

// The shop cancelled this order (Damian, 2026-12-21): its reason, or the no-reason line, then back to the menu.
export function Cancelled({ t, reason, byClock, onMenu }) {
	return (
		<main className="notice" aria-live="polite">
			<div className="moon">
				<Icon name="alert" />
			</div>
			<h1 className="h">{t("cancelled")}</h1>
			<p className="mm">{byClock ? t("not_serving") : reason || t("cancel_none")}</p>
			<button className="ghost mm" onClick={onMenu}>
				{t("back_menu")} <Icon name="right" />
			</button>
		</main>
	);
}

export function Notice({ t, kind, onBrowse, onRetry }) {
	const icon = { closed: "moon", in_chat: "chat", expired: "clock", error: "alert" }[kind];
	return (
		<main className="notice" aria-live="polite">
			<div className="moon">
				<Icon name={icon} />
			</div>
			<h1 className="h">{t(kind)}</h1>
			{kind !== "error" && <p className="mm">{t(`${kind}_sub`)}</p>}
			{kind === "closed" && (
				<button className="ghost mm" onClick={onBrowse}>
					{t("see_menu")} <Icon name="right" />
				</button>
			)}
			{kind === "error" && (
				<button className="ghost mm" onClick={onRetry}>
					{t("retry")} <Icon name="right" />
				</button>
			)}
		</main>
	);
}
