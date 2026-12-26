import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { foldGroups } from "../../utils/menuGroups";
import { waitMin } from "../../utils/waitingTimeUtils";
import { pictureUrl } from "../../api/orderPage";
import { PICKS, addCap, catOf, catTitle, dishMove, dishName, homeBanners, homeCards, homeTags, opensSheet, tagItems, tagOf } from "../logic";
import { couponText } from "../../utils/couponUtils";

// A poster tile (approved mockup B, 2026-12-24): title on top, the cut-out dish rising from the bottom, on one flat colour.
// Without a picture (none set, or it fails to load) it is a short tile with only its title.
function Tile({ card, count, i, onClick }) {
	const [failed, setFailed] = useState(null);
	const has = card.path && failed !== card.path;
	return (
		<button
			className={`cat${card.wide ? " wide" : ""}${has ? " has" : ""}${card.title.length > 9 ? " long" : ""}`}
			style={{ "--c": card.colour, "--t": card.text, "--i": Math.min(i, 8) }}
			onClick={onClick}>
			<span className="tt">
				<b>{card.title}</b>
				{has && <em className="mm">{count}</em>}
			</span>
			{has && (
				<span className="pic">
					<img src={pictureUrl(card.path)} alt="" style={{ transform: dishMove(card.pos) }} onError={() => setFailed(card.path)} />
				</span>
			)}
		</button>
	);
}

// Banners (mockup O1, 2026-12-23): edge to edge at the top of Home, a slide every 4 s, held while a finger is on them.
// Not tappable; dots only with two or more.
function Banners({ list }) {
	const box = useRef(null);
	const [at, setAt] = useState(0);
	const held = useRef(false);
	useEffect(() => {
		if (list.length < 2) return;
		const id = setInterval(() => {
			const el = box.current;
			if (!el || held.current) return;
			const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % list.length;
			el.scrollTo({ left: next * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
		}, 4000);
		return () => clearInterval(id);
	}, [list.length]);
	if (!list.length) return null;
	const hold = (on) => () => (held.current = on);
	return (
		<div className="bnr" aria-hidden="true">
			<div
				className="slides"
				ref={box}
				onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
				onPointerDown={hold(true)}
				onPointerUp={hold(false)}
				onPointerCancel={hold(false)}
				onTouchStart={hold(true)}
				onTouchEnd={hold(false)}>
				{list.map((b) => (
					<img key={b.id} src={pictureUrl(b.path)} alt="" draggable="false" />
				))}
			</div>
			{list.length > 1 && (
				<div className="dots2">
					{list.map((b, i) => (
						<i key={b.id} className={i === at ? "on" : ""} />
					))}
				</div>
			)}
		</div>
	);
}

// The cards fade up in turn the first time Home shows in a visit, not on every return (Damian, 2026-12-23).
let homeSeen = false;

export function Home({ t, lang, items, cats, picks = [], stamps, open, part, browse, home, onCategory, onCoupons, onAbout, onPrivacy }) {
	const per = stamps?.per ?? 10;
	const [first] = useState(() => !homeSeen);
	useEffect(() => {
		homeSeen = true;
	}, []);
	return (
		<main className={`home${first ? " first" : ""}`}>
			<Banners list={homeBanners(home)} />
			<div className={`status${open ? "" : " off"}`} style={{ marginBottom: 12 }}>
				<span>
					<i />
					{open ? t(part === "night" ? "open_night" : "open_day") : t("closed_chip")}
				</span>
			</div>
			{browse && <p className="browse mm">{t("view_menu_only")}</p>}
			<button className="stamps" onClick={onCoupons}>
				<span className="dots" aria-hidden="true">
					{Array.from({ length: per }, (_, i) => (
						<i key={i} className={i < (stamps?.card ?? 0) ? "on" : ""} />
					))}
				</span>
				<p className="num">
					{t("stamps", { n: stamps?.card ?? 0, of: per })}
					<span className="mm">{stamps?.coupons > 0 ? t("coupon_ready", { n: stamps.coupons, v: couponText({ amount: stamps.value, percent: stamps.percent }) }) : t("stamps_sub", { per: 100 })}</span>
				</p>
				<Icon name="right" />
			</button>
			<div className="cats">
				{homeCards([...cats, ...homeTags(items), ...(picks.length ? [PICKS] : [])], home, lang).map((c, i) => {
					const n = c.cat === PICKS ? picks.length : (tagOf(c.cat) ? tagItems(c.cat, items) : items.filter((x) => catOf(x) === c.cat)).length;
					return <Tile key={c.cat} card={c} count={t("dishes", { n })} i={i} onClick={() => onCategory(c.cat)} />;
				})}
			</div>
			<footer className="foot mm">
				<button onClick={onAbout}>{t("about_pillow")}</button>
				<button onClick={onPrivacy}>{t("privacy")}</button>
			</footer>
		</main>
	);
}

export function Category({ t, lang, cat, cats, items, popular, picks = [], cart, canOrder, onCategory, onPick, onDrop }) {
	// Menu groups fold into one row in a category (2026-12-23); Popular lists real dishes.
	// A tag card (2026-12-23) lists the real dishes carrying the tag, like Popular; its tab shows while it is open.
	const list = cat === PICKS ? picks : cat === "popular" ? popular : tagOf(cat) ? tagItems(cat, items) : foldGroups(items.filter((i) => catOf(i) === cat));
	const title = (c) => (c === "popular" ? t("popular") : catTitle(c, lang));
	const tabs = [...(cat === PICKS ? [PICKS] : []), ...(popular.length ? ["popular"] : []), ...(tagOf(cat) ? [cat] : []), ...cats];
	const nav = useRef(null);
	useLayoutEffect(() => {
		nav.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "smooth" });
	}, [cat, tabs.length]);
	return (
		<main>
			<h1 className="cathead">{title(cat)}</h1>
			<nav className="tabs" aria-label="Categories" ref={nav}>
				{tabs.map((c) => (
					<button key={c} className="mm" aria-pressed={c === cat} onClick={() => onCategory(c)}>
						{title(c)}
					</button>
				))}
			</nav>
			<div className="listbox" key={cat}>
				{list.map((item) => {
					if (item.isGroup) {
						const inGroup = cart.filter((l) => item.members.some((m) => m.id === l.menu_item_id)).reduce((n, l) => n + l.quantity, 0);
						const open = item.members.some((m) => m.is_active !== false && m.left !== 0 && addCap(m, cart) > 0);
						return (
							<div key={item.id} className={`lrow${inGroup && canOrder ? " has" : ""}${open ? "" : " out"}`}>
								<button className="lmain" disabled={!open} onClick={() => onPick(item)}>
									<div className="mmn">{item.name_burmese}</div>
									<div className="why mm">{open ? t("kinds", { n: item.members.length }) : t("sold_out")}</div>
								</button>
								{canOrder ? (
									<button className="lend" disabled={!open} aria-label={`${t("add")} ${item.name_burmese}`} onClick={() => onPick(item)}>
										<span className="p num mm">{t("from_price", { p: Number(item.price) })}</span>
										<span className="pl" aria-hidden="true">
											{inGroup ? <b className="num">{inGroup}</b> : <Icon name="plus" />}
										</span>
									</button>
								) : (
									<span className="p num mm">{t("from_price", { p: Number(item.price) })}</span>
								)}
							</div>
						);
					}
					const inCart = cart.filter((l) => l.menu_item_id === item.id).reduce((s, l) => s + l.quantity, 0);
					const out = item.is_active === false || item.left === 0;
					const why = out ? t(item.is_active !== false && item.out === "soon" ? "out_soon" : "sold_out") : item.held ? t("on_hold") : item.cook_until ? t("out_wait", { n: waitMin(item.cook_until) }) : null;
					const cap = addCap(item, cart);
					// Not taking orders: no buttons to add with; a dish with parts or add-ons still opens to look (Damian, 2026-12-27).
					const blocked = out || (cap < 1 && !inCart) || (!canOrder && !opensSheet(item));
					// In the cart: "− ฿price +" (Damian, 2026-12-23); the count sits on the plus.
					return (
						<div key={item.id} className={`lrow${inCart && canOrder ? " has" : ""}${out || item.held ? " out" : ""}`}>
							<button className="lmain" disabled={blocked} onClick={() => onPick(item)}>
								<div className="mmn">
									{dishName(item, lang)}
									{!out && !item.held && item.left != null && item.left <= 5 && <span className="tag2">{t("left", { n: item.left })}</span>}
								</div>
								{why && <div className="why">{why}</div>}
							</button>
							{!canOrder ? (
								<span className="p num">฿{Number(item.price)}</span>
							) : inCart ? (
								<div className="lstep">
									<button className="pl" aria-label={t("less")} onClick={() => onDrop(item)}>
										<Icon name="minus" />
									</button>
									<span className="p num">฿{Number(item.price)}</span>
									<button className="pl plus" aria-label={t("more")} disabled={out || cap < 1} onClick={() => onPick(item)}>
										<Icon name="plus" />
										<b className="cnt num" key={inCart}>
											{inCart}
										</b>
									</button>
								</div>
							) : (
								<button className="lend" disabled={blocked} aria-label={`${t("add")} ${dishName(item, lang)}`} onClick={() => onPick(item)}>
									<span className="p num">฿{Number(item.price)}</span>
									<span className="pl" aria-hidden="true">
										<Icon name="plus" />
									</span>
								</button>
							)}
						</div>
					);
				})}
			</div>
		</main>
	);
}

export function CartBar({ t, cart, onOpen }) {
	if (!cart.length) return null;
	const count = cart.reduce((s, l) => s + l.quantity, 0);
	const total = cart.reduce((s, l) => s + l.unit * l.quantity, 0);
	return (
		<>
			<div className="barfade" aria-hidden="true" />
			<button className="cartbar" onClick={onOpen}>
				{/* The count and total roll in on every change, so an add always answers (Damian, 2026-12-23). */}
				<span className="n num roll" key={`n${count}`}>
					{count}
				</span>
				<span className="t num roll" key={`t${total}`}>
					฿{total}
				</span>
				<span className="b mm">
					{t("continue")} <Icon name="right" />
				</span>
			</button>
		</>
	);
}
