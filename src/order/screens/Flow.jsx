import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { Ticket } from "../components/Ticket";
import { StampCard } from "../components/StampCard";
import { ResendDetails } from "./ResendDetails";
import { CartExtras } from "./CartExtras";
import { cartWait, dishName, lineCap, overStock, holdLine, myDigits, newStamps, payLeft, savedNear } from "../logic";
import { couponOff, couponText } from "../../utils/couponUtils";

// A delivery fee as the customer sees it: 0 is FREE (Damian, 2026-12-26). Slips and prints leave the line out instead.
const Fee = ({ t, fee, className = "" }) => (Number(fee) > 0 ? <span className={`num ${className}`}>฿{Number(fee)}</span> : <span className={`free ${className}`}>{t("fee_free")}</span>);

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

// coupon: false, "stamp", or the id of a coupon the shop gave (one per order, 2026-12-24).
export function Cart({ t, lang, cart, byId, gone, over, stamps, given = [], coupon, busy, block, resend = null, sentBack = false, extras = [], onExtra, onCoupon, onRemove, onSetQty, onContinue, onResend }) {
	const live = cart.filter((l) => !gone.includes(l.key));
	const food = live.reduce((s, l) => s + l.unit * l.quantity, 0);
	const gift = given.find((g) => g.id === coupon);
	const stamp = { amount: stamps?.value ?? 69, percent: stamps?.percent };
	const used = coupon === "stamp" ? stamp : gift;
	const off = used ? couponOff(used, food) : 0;
	const goneNames = cart.filter((l) => gone.includes(l.key)).map((l) => dishName(byId[l.menu_item_id] ?? { name_burmese: "?" }, lang));
	const wait = cartWait(live, byId);
	const blocked = goneNames.length > 0 || overStock(over) || !live.length;
	return (
		<main className={`page${extras.length ? " withxs" : ""}`}>
			<Progress at={1} />
			<h1 className="h">{t("cart")}</h1>
			{(goneNames.length > 0 || sentBack || overStock(over)) && (
				<div className="gonebox" role="alert">
					<Icon name="alert" />
					<span className="mm">{goneNames.length ? t("gone", { names: goneNames.join(", ") }) : t("change_cart")}</span>
				</div>
			)}
			{cart.length === 0 ? (
				<p className="mm" style={{ marginTop: 18, color: "#5d5145", fontWeight: 600 }}>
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
									{wait.lines[l.key] && (
										<div className="sub mm waits">
											<Icon name="clock" />
											{t("line_wait", { n: wait.lines[l.key] })}
										</div>
									)}
									{max != null && (
										<>
											<div className="sub mm" style={{ color: "#a2400f", fontWeight: 700 }}>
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
									<button onClick={() => onSetQty(l.key, l.quantity + 1)} disabled={lineCap(item, (l.choices ?? []).map((c) => c.menu_item_id), cart) < 1} aria-label="+">
										<Icon name="plus" />
									</button>
								</div>
							</div>
						);
					})}
				</div>
			)}
			{live.length > 0 &&
				given.map((g) => (
					<button key={g.id} className="coupon mm" aria-pressed={coupon === g.id} onClick={() => onCoupon(coupon === g.id ? false : g.id)}>
						<Icon name="ticket" />
						{coupon === g.id ? t("coupon_on") : t("use_coupon", { v: couponText(g) })}
						{coupon === g.id && <Icon name="check" style={{ marginLeft: "auto" }} />}
					</button>
				))}
			{stamps?.coupons > 0 && live.length > 0 && (
				<button className="coupon mm" aria-pressed={coupon === "stamp"} onClick={() => onCoupon(coupon === "stamp" ? false : "stamp")}>
					<Icon name="ticket" />
					{coupon === "stamp" ? t("coupon_on") : t("use_coupon", { v: couponText(stamp) })}
					{coupon === "stamp" && <Icon name="check" style={{ marginLeft: "auto" }} />}
				</button>
			)}
			<div className="card">
				<div className="tot">
					<span className="mm">{t("food")}</span>
					<span className="num">฿{food}</span>
				</div>
				{off > 0 && (
					<div className="tot">
						<span className="mm">{t("discount") + (used.percent ? ` ${couponText(used)}` : "")}</span>
						<span className="num">−฿{off}</span>
					</div>
				)}
				{resend?.fulfilment !== "pickup" && (
					<div className="tot">
						<span className="mm">{t("delivery")}</span>
						{resend?.fee != null ? <Fee t={t} fee={resend.fee} /> : <span className="mm">{t("next_step")}</span>}
					</div>
				)}
				<div className="tot big">
					<span className="mm">{t("total")}</span>
					<span className="num">฿{food - off + (resend?.fee ?? 0)}</span>
				</div>
			</div>
			{wait.total > 0 && (
				<div className="gonebox">
					<Icon name="clock" />
					<span className="mm">{t("order_wait", { n: wait.total })}</span>
				</div>
			)}
			{resend && <ResendDetails t={t} details={resend} onEdit={onContinue} />}
			<div className={`btmcta${extras.length ? " dock" : ""}`}>
				<CartExtras t={t} lang={lang} extras={extras} onTap={onExtra} />
				{block && <p className="waitline mm">{t(block)}</p>}
				<button className={`cta${busy ? " busy" : ""}`} disabled={blocked || busy || !!block} onClick={resend ? onResend : onContinue}>
					<span className="mm">{t(resend ? "send" : "continue")}</span>
					{!blocked && !block && <Icon name="right" />}
				</button>
			</div>
		</main>
	);
}

// Deliver or pick up; then a saved place, our places (tap one to see its buildings) or somewhere else.
// No room number: we deliver to the building (Damian, 2026-12-22).
export function Place({ t, state, menu, food, busy, onPlace }) {
	const d = state?.draft ?? {};
	const saved = state?.saved_place?.address ? state.saved_place : null;
	const places = menu.places ?? [];
	const savedHit = saved ? savedNear(places, saved.address) : null;
	const [mode, setMode] = useState(d.fulfilment ?? "delivery");
	const [where, setWhere] = useState(saved ? "saved" : "");
	const [building, setBuilding] = useState(null);
	const [address, setAddress] = useState("");
	const [showNear, setShowNear] = useState(false);
	const [phone, setPhone] = useState(saved?.phone ?? d.phone ?? "");
	// A returning customer's name shows as text with Edit; a changed name renames them on approval (Damian, 2026-12-23).
	// Sent back by the stock check: the name stays as sent, no Edit (Damian, 2026-12-24).
	const sentAs = d.status === "collecting" && d.fulfilment ? d.messenger_name?.trim() || "" : "";
	const known = sentAs || state?.name?.trim() || "";
	const [name, setName] = useState(known);
	const [editing, setEditing] = useState(!known);
	const nameOk = !!name.trim();
	const [tried, setTried] = useState(false);
	const open = where.startsWith("near:") ? places.find((p) => `near:${p.place}` === where) : null;
	const near = open ?? (where === "saved" ? savedHit?.place : null);
	const needPhone = mode === "delivery" && where !== "" && !near;
	const phoneOk = /^[+\d][\d\s-]{7,18}$/.test(phone.trim());
	const from = Math.min(...places.map((p) => Number(p.fee)));
	const fee = mode === "pickup" ? 0 : near ? Number(near.fee) : null;
	const needBuilding = !!open?.buildings?.length && !building;
	const ready = nameOk && (mode === "pickup" || (where !== "" && !needBuilding && (where !== "new" || address.trim()) && (!needPhone || phoneOk)));
	const pickPlace = (p) => {
		setWhere(`near:${p.place}`);
		setBuilding(null);
	};
	const go = () => {
		setTried(true);
		if (!ready) return;
		const who = name.trim().replace(/\s+/g, " ");
		if (mode === "pickup") return onPlace({ fulfilment: "pickup", name: who });
		if (open) return onPlace({ fulfilment: "delivery", nearby: open.place, building, phone: phone.trim() || null, name: who });
		if (where === "saved" && savedHit)
			return onPlace({ fulfilment: "delivery", nearby: savedHit.place.place, building: savedHit.building, phone: phone.trim() || null, name: who });
		onPlace({ fulfilment: "delivery", address: where === "saved" ? saved.address : address, phone: phone.trim(), name: who });
	};
	const nameBox = !editing ? (
		<>
			<div className="lbl">{t("name")}</div>
			<div className="namerow">
				<span>{known}</span>
				{!sentAs && (
					<button type="button" className="mm" aria-label={t("name_edit_label")} onClick={() => setEditing(true)}>
						<Icon name="edit" />
						{t("name_edit")}
					</button>
				)}
			</div>
		</>
	) : (
		<>
			<div className="lbl">{t("name")}</div>
			<input
				autoFocus={!!known}
				className={`input${tried && !nameOk ? " bad" : ""}`}
				autoComplete="name"
				maxLength={40}
				value={name}
				placeholder={t("name_ph")}
				onChange={(e) => setName(e.target.value)}
				aria-label={t("name")}
			/>
			{tried && !nameOk && <p className="err mm">{t("name_need")}</p>}
			{known && (
				<>
					<p className="namekeep mm">{t("name_keep")}</p>
					<button
						type="button"
						className="ghost no wide mm"
						onClick={() => {
							setName(known);
							setEditing(false);
						}}
					>
						{t("cancel_order")}
					</button>
				</>
			)}
		</>
	);
	return (
		<main className="page">
			<Progress at={2} />
			<h1 className="h">{t("where")}</h1>
			{!state?.saved_place && (
				<p className="fillnote mm">
					<Icon name="alert" />
					<span>{t("fill_once")}</span>
				</p>
			)}
			<div className="seg dark" role="radiogroup">
				<button role="radio" aria-checked={mode === "delivery"} className="mm" onClick={() => setMode("delivery")}>
					<Icon name="bag" />
					{t("deliver")}
				</button>
				<button role="radio" aria-checked={mode === "pickup"} className="mm" onClick={() => setMode("pickup")}>
					<Icon name="store" />
					{t("pickup")}
				</button>
			</div>
			{mode === "pickup" ? (
				<>
					<div className="place" style={{ marginTop: 12 }}>
						<span className="ic">
							<Icon name="store" />
						</span>
						<div>
							<div className="mmn">Shal Phyoke</div>
							<div className="sub mm">{t("pickup_note")}</div>
						</div>
					</div>
					{nameBox}
				</>
			) : (
				<>
					{/* Name and phone first, places after (Damian, 2026-12-23). The phone is still optional for nearby places. */}
					{nameBox}
					<div className="lbl">{t("phone")}</div>
					<input
						className={`input num${tried && needPhone && !phoneOk ? " bad" : ""}`}
						type="tel"
						inputMode="tel"
						autoComplete="tel"
						value={phone}
						placeholder={t("phone_ph")}
						onChange={(e) => setPhone(e.target.value)}
						aria-label={t("phone")}
					/>
					{tried && needPhone && !phoneOk && <p className="err mm">{t("phone_need")}</p>}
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
									{savedHit ? <Fee t={t} fee={savedHit.place.fee} className="fee" /> : <span className="fee mm">{t("admin_fee")}</span>}
								</button>
							</>
						)}
						{places.length > 0 && where === "new" && !showNear ? (
							<button type="button" className="fold" aria-expanded="false" onClick={() => setShowNear(true)}>
								<span className="mm">{t("nearby")}</span>
								<small className="mm num">{t("nearby_fold", { n: places.length, fee: from > 0 ? `฿${from}` : t("fee_free") })}</small>
								<Icon name="down" />
							</button>
						) : (
							places.length > 0 && <div className="lbl">{t("nearby")}</div>
						)}
						{(where !== "new" || showNear) &&
							places.map((p) => {
							const on = where === `near:${p.place}`;
							return (
								<div key={p.place} className={`pgrp${on ? " on" : ""}`}>
									<button className="pg-h" role="radio" aria-checked={on} aria-expanded={p.buildings?.length ? on : undefined} onClick={() => pickPlace(p)}>
										<span className="mmn">{p.place}</span>
										<Fee t={t} fee={p.fee} />
									</button>
									{on && p.buildings?.length > 0 && (
										<div className="bopen">
											<div>
												<div className="sub mm">{t("which_building")}</div>
												<div className="bchips" role="radiogroup" aria-label={t("which_building")}>
													{p.buildings.map((b) => (
														<button key={b} role="radio" aria-checked={building === b} onClick={() => setBuilding(b)}>
															{b}
														</button>
													))}
											</div>
												{tried && !building && <p className="err mm">{t("building_need")}</p>}
												</div>
										</div>
									)}
								</div>
							);
						})}
						<button
							className="else"
							role="radio"
							aria-checked={where === "new"}
							onClick={() => {
								setWhere("new");
								setShowNear(false);
							}}
						>
							<Icon name="pin" />
							<span>
								<span className="mmn mm">{t("new_place")}</span>
								<small className="mm">{t("other_desc")}</small>
							</span>
						</button>
						{where === "new" && <div className="lbl">{t("address_lbl")}</div>}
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
						{tried && where === "" && <p className="err mm">{t("place_need")}</p>}
					</div>
				</>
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

export function Waiting({ t, lang, state, now, busy, requestSent, canRemind, onRemind, onCancel, onRequest, onBrowse }) {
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
			{/* Remind the shop (3 min into the wait, then every 3 min) and Cancel, side by side (Damian, 2026-12-22). */}
			<div className="rgrp">
				<button className="remind mm" disabled={busy || !canRemind} onClick={onRemind}>
					<Icon name="alert" />
					{t("remind_shop")}
				</button>
				<button className="ghost no mm" disabled={busy} onClick={onCancel}>
					{t("cancel_order")}
				</button>
			</div>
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
					<button className={`cta mm${busy ? " busy" : ""}`} disabled={busy} onClick={onWait}>
						{t("wait_more")}
					</button>
				</div>
			</div>
		</>
	);
}

// One tap on Cancel asks first (Damian, 2026-12-23): taps by mistake cancelled real orders.
export function SureCancel({ t, busy, onCancel, onKeep }) {
	return (
		<>
			<div className="scrim" onClick={onKeep} />
			<div className="ask" role="dialog" aria-modal="true" aria-labelledby="sure-h">
				<div className="grab" />
				<h2 id="sure-h" className="mm">
					{t("sure_cancel")}
				</h2>
				<div className="rgrp">
					<button className="ghost no mm" disabled={busy} onClick={onCancel}>
						{t("cancel_order")}
					</button>
					<button className="cta mm" disabled={busy} onClick={onKeep}>
						{t("keep_order")}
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
			<p className="mm" style={{ margin: "4px 0 0", fontSize: 13.5, fontWeight: 600, color: "#5d5145" }}>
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
	const acct = options.find((x) => x.number) ?? null;
	const kpay = (state.ways ?? []).some((x) => x.method === "kpay");
	const left = payLeft(d, now);
	const label = { promptpay: "PromptPay", truemoney: "TrueMoney" };
	return (
		<main className="page">
			<Progress at={3} />
			{/* Amount first, the time left beside it; one solid upload button pinned below (Damian, 2026-12-22). */}
			<div className="payhead">
				<div>
					<h1 className="mm">{t("pay")}</h1>
					<b className="num burstwrap">
						฿{Number(state.quote?.total ?? 0)}
						<Burst />
					</b>
				</div>
				{left != null && (
					<span className="timer mm num">
						<Icon name="clock" />
						{t("pay_left_short", { n: lang === "my" ? myDigits(left) : left })}
					</span>
				)}
			</div>
			{methods.length > 1 && (
				<div className="ptabs" role="radiogroup">
					{methods.map((m) => (
						<button key={m} role="radio" aria-checked={m === method} onClick={() => setMethod(m)}>
							{label[m] ?? m}
						</button>
					))}
				</div>
			)}
			{w?.qr_url && (
				<>
					<div className="qr">
						<img src={w.qr_url} alt={`${label[w.method] ?? w.method} QR`} />
					</div>
					{(w.bank || w.name) && <div className="who qrwho mm">{[w.bank, w.name].filter(Boolean).join(" · ")}</div>}
				</>
			)}
			{acct?.number && (
				<div className="acct">
					<div>
						{!w?.qr_url && (acct.bank || acct.name) && <div className="who mm">{[acct.bank, acct.name].filter(Boolean).join(" · ")}</div>}
						<b className="num">{acct.number}</b>
					</div>
					<button
						onClick={() => {
							navigator.clipboard?.writeText(acct.number.replace(/[\s-]/g, ""));
							setCopied(true);
						}}>
						<Icon name="copy" />
						{copied ? t("copied") : t("copy")}
					</button>
				</div>
			)}
			<input
				ref={file}
				type="file"
				accept="image/jpeg,image/png,image/webp,image/heic"
				hidden
				onChange={(e) => e.target.files?.[0] && onSlip(e.target.files[0], method)}
			/>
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
			<button className="ghost no wide mm" disabled={busy} onClick={onCancel}>
				{t("cancel_order")}
			</button>
			<div className="btmcta">
				<button className={`cta${busy ? " busy" : ""}`} disabled={busy} onClick={() => file.current?.click()}>
					<span className="mm">{busy ? t("uploading") : t("upload")}</span>
					<Icon name="up" />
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

// The special request's ticks, usual notes and free text. A screen after the slip; a sheet over the wait (Damian, 2026-12-23).
const NO_PICKS = { ticks: [], usual: [], text: "" };
function RequestFields({ t, lang, state, v, setV }) {
	const ticks = state?.ticks ?? [];
	const usual = state?.usual_notes ?? [];
	const flip = (key, x) => setV({ ...v, [key]: v[key].includes(x) ? v[key].filter((y) => y !== x) : [...v[key], x] });
	return (
		<>
			{ticks.length > 0 && (
				<div className="card" style={{ padding: "4px 14px" }}>
					{ticks.map((k) => (
						<button key={k.key} className="ch" role="checkbox" aria-checked={v.ticks.includes(k.key)} onClick={() => flip("ticks", k.key)}>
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
							<button key={u} className="mm" aria-pressed={v.usual.includes(u)} onClick={() => flip("usual", u)}>
								{v.usual.includes(u) && <Icon name="check" style={{ width: 14, height: 14 }} />}
								{u}
							</button>
						))}
					</div>
				</>
			)}
			<div className="lbl">{t("anything")}</div>
			<textarea className="input" value={v.text} maxLength={200} placeholder={t("note_ph")} onChange={(e) => setV({ ...v, text: e.target.value })} aria-label={t("anything")} />
		</>
	);
}

export function Request({ t, lang, state, busy, sendLabel, onSend }) {
	const [v, setV] = useState(NO_PICKS);
	return (
		<main className="page">
			<Progress at={4} />
			<h1 className="h">{t("request")}</h1>
			<RequestFields t={t} lang={lang} state={state} v={v} setV={setV} />
			<div className="btmcta">
				<button className={`cta${busy ? " busy" : ""}`} disabled={busy} onClick={() => onSend(v)}>
					<span className="mm">{sendLabel ?? t("send")}</span>
					<Icon name="right" />
				</button>
			</div>
		</main>
	);
}

// Over the Waiting screen: the same request as a sheet, so the customer never leaves the wait.
export function RequestSheet({ t, lang, state, busy, onSend, onClose }) {
	const [v, setV] = useState(NO_PICKS);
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
			<div className="sh2 fit" role="dialog" aria-modal="true" aria-labelledby="req-title">
				<div className="hd">
					<div className="grab" />
					<div className="r1">
						<h2 id="req-title" className="mm">
							{t("request")}
						</h2>
						<button className="x" onClick={onClose} aria-label={t("close")}>
							<Icon name="x" />
						</button>
					</div>
				</div>
				<div className="body">
					<RequestFields t={t} lang={lang} state={state} v={v} setV={setV} />
				</div>
				<div className="ft">
					<button className={`cta${busy ? " busy" : ""}`} disabled={busy} onClick={() => onSend(v)}>
						<span className="mm">{t("send_request")}</span>
						<Icon name="right" />
					</button>
				</div>
			</div>
		</>
	);
}

// A few dots that fly out once from a moment worth marking: the order placed, the order approved (Damian, 2026-12-23).
const BURST = ["#1c1a17", "#f39c12", "#fffaf0", "#9cc46b"];
const Burst = () => (
	<span className="burst" aria-hidden="true">
		{Array.from({ length: 10 }, (_, i) => (
			<i key={i} style={{ "--a": `${i * 36 + 8}deg`, "--d": `${i % 2 ? 44 : 58}px`, background: BURST[i % BURST.length] }} />
		))}
	</span>
);

export function Placed({ t, lang, state, onTrack, onMenu }) {
	const d = state.draft;
	const q = state.quote ?? {};
	return (
		<main className="done">
			<div className="seal2">
				<Icon name="check" />
				<Burst />
			</div>
			<h1 className="h">{t("placed")}</h1>
			<StampCard t={t} stamps={state.stamps} fresh={newStamps(state.stamps ?? { card: 0 }, q.subtotal ?? 0)} live />
			{/* The whole order in one plain card, no paper ticket (Damian, 2026-12-22). */}
			<div className="card ocard">
				<div className="ohead">
					<b className="num">{d.order_number}</b>
					<span className="mm">{d.fulfilment === "delivery" ? t("deliver") : t("pickup")}</span>
				</div>
				{d.fulfilment === "delivery" && d.address && (
					<div className="owhere mm">
						<Icon name="pin" />
						<span>
							{d.address}
							{d.phone && <span className="num"> · {d.phone}</span>}
						</span>
					</div>
				)}
				{(q.lines ?? []).map((l, i) => (
					<div className="line" key={i}>
						<span className="q num">{l.quantity}</span>
						<div>
							<div className="mmn">{dishName(l, lang)}</div>
							{l.extras?.length > 0 && <div className="sub">+ {l.extras.map((x) => dishName(x, lang)).join(", ")}</div>}
							{l.note && <div className="sub">“{l.note}”</div>}
						</div>
						<span className="p num">฿{Number(l.line_total)}</span>
					</div>
				))}
				<div className="tot">
					<span className="mm">{t("food")}</span>
					<span className="num">฿{Number(q.subtotal ?? 0)}</span>
				</div>
				{Number(q.discount) > 0 && (
					<div className="tot">
						<span className="mm">{t("discount") + (q.discount_percent ? ` ${Number(q.discount_percent)}%` : "")}</span>
						<span className="num">−฿{Number(q.discount)}</span>
					</div>
				)}
				{d.fulfilment === "delivery" && (
					<div className="tot">
						<span className="mm">{t("delivery")}</span>
						<Fee t={t} fee={q.delivery_fee} />
					</div>
				)}
				<div className="tot big">
					<span className="mm">{t("total")}</span>
					<span className="num">฿{Number(q.total ?? 0)}</span>
				</div>
			</div>
			{d.track_token && (
				<button className="track" onClick={onTrack}>
					<Icon name="bag" />
					<span className="mm">{t("track")}</span>
				</button>
			)}
			<button className="ghost mm" onClick={onMenu}>
				{t("back_menu")} <Icon name="right" />
			</button>
		</main>
	);
}

const dayMonth = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

// A tear-off ticket (mockup A, 2026-12-26): its value on the stub, the shop's note as the headline.
const Coupon = ({ value, title, until }) => (
	<li className="cpn">
		<div className="in">
			<div className="stub">
				<img src="/logo.svg" alt="" />
				<b className="num">{value}</b>
				<i>OFF</i>
			</div>
			<div className="bd">
				<strong className="mm">{title}</strong>
				{until && <span className="mm">{until}</span>}
			</div>
		</div>
	</li>
);

// The stamp card first, then every coupon: the shop's, then the stamp card's.
export function Coupons({ t, stamps, given = [] }) {
	const per = stamps?.per ?? 10;
	const full = Math.max(0, stamps?.coupons ?? 0);
	return (
		<main className="page">
			<h1 className="h">{t("stamp_card")}</h1>
			<StampCard t={t} stamps={stamps} flat />
			<h2 className="h second">{t("coupons")}</h2>
			{given.length + full > 0 ? (
				<>
					<ul className="cpns">
						{given.map((g) => (
							<Coupon key={g.id} value={couponText(g)} title={g.note || t("coupon_card", { v: couponText(g) })} until={g.expires_on && t("until", { d: dayMonth(g.expires_on) })} />
						))}
						{Array.from({ length: full }, (_, i) => (
							<Coupon key={i} value={couponText({ amount: stamps.value, percent: stamps.percent })} title={t("stamp_full", { n: per })} />
						))}
					</ul>
					<p className="cpnote mm">{t("coupon_rule")}</p>
				</>
			) : (
				<p className="card mm" style={{ fontSize: 13.5, fontWeight: 600 }}>
					{t("coupons_none", { left: per - (stamps?.card ?? 0) })}
				</p>
			)}
			{stamps?.used > 0 && <p className="cpnote mm">{t("coupons_used", { n: stamps.used })}</p>}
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

// closed: a line for a day the shop is closed, instead of its usual hours.
export function Notice({ t, kind, reopen, closed, onBrowse, onRetry }) {
	const icon = { closed: "moon", paused: "hour", in_chat: "chat", expired: "clock", error: "alert" }[kind];
	return (
		<main className="notice" aria-live="polite">
			<div className="moon">
				<Icon name={icon} />
			</div>
			<h1 className="h">{t(kind)}</h1>
			{kind === "paused" ? (
				<p className="mm">{reopen ? t("paused_at", { t: reopen }) : t("paused_soon")}</p>
			) : (
				kind !== "error" && <p className="mm">{(kind === "closed" && closed) || t(`${kind}_sub`)}</p>
			)}
			{(kind === "closed" || kind === "paused") && (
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
