import { useState } from "react";
import { Icon } from "../components/Icon";
import { foldGroups } from "../../utils/menuGroups";
import { pictureUrl } from "../../api/orderPage";
import { addCap, catOf, catTitle, categoryColour, dishName } from "../logic";

// A picture Damian uploads later: until then (or if it fails), the warm placeholder colour.
function Picture({ name }) {
	const [ok, setOk] = useState(true);
	return <div className="pic">{ok && <img src={pictureUrl(name)} alt="" loading="lazy" onError={() => setOk(false)} />}</div>;
}

export function Home({ t, lang, items, cats, popular, stamps, open, part, browse, onCategory, onCoupons }) {
	const per = stamps?.per ?? 10;
	return (
		<main className="home">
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
					<span className="mm">{stamps?.coupons > 0 ? t("coupon_ready", { n: stamps.coupons, v: stamps.value }) : t("stamps_sub", { per: 100 })}</span>
				</p>
				<Icon name="right" />
			</button>
			{popular.length > 0 && (
				<button className="pop" onClick={() => onCategory("popular")} aria-label={t("popular")}>
					<Picture name="popular.webp" />
					<span className="mm">{t("popular")}</span>
				</button>
			)}
			{cats.map((c, i) => (
				<button key={c} className="cat" style={{ "--c": categoryColour(i) }} onClick={() => onCategory(c)}>
					<Picture name={`cat-${c.toLowerCase()}.webp`} />
					<div className="wash" />
					<div className="tt">
						<b>{catTitle(c, lang, true)}</b>
						<em className="mm">{t("dishes", { n: items.filter((x) => catOf(x) === c).length })}</em>
					</div>
				</button>
			))}
		</main>
	);
}

export function Category({ t, lang, cat, cats, items, popular, cart, canOrder, onCategory, onPick, onDrop }) {
	// Menu groups fold into one row in a category (2026-12-23); Popular lists real dishes.
	const list = cat === "popular" ? popular : foldGroups(items.filter((i) => catOf(i) === cat));
	const title = (c) => (c === "popular" ? t("popular") : catTitle(c, lang));
	const tabs = [...(popular.length ? ["popular"] : []), ...cats];
	return (
		<main>
			<h1 className="cathead">{title(cat)}</h1>
			<nav className="tabs" aria-label="Categories">
				{tabs.map((c) => (
					<button key={c} className="mm" aria-pressed={c === cat} onClick={() => onCategory(c)}>
						{title(c)}
					</button>
				))}
			</nav>
			<div className="listbox">
				{list.map((item) => {
					if (item.isGroup) {
						const inGroup = cart.filter((l) => item.members.some((m) => m.id === l.menu_item_id)).reduce((n, l) => n + l.quantity, 0);
						const open = item.members.some((m) => m.is_active !== false && m.left !== 0 && addCap(m, cart) > 0);
						return (
							<div key={item.id} className={`lrow${inGroup ? " has" : ""}${open ? "" : " out"}`}>
								<button className="lmain" disabled={!canOrder || !open} onClick={() => onPick(item)}>
									<div className="mmn">{item.name_burmese}</div>
									<div className="why mm">{open ? t("kinds", { n: item.members.length }) : t("sold_out")}</div>
								</button>
								<button className="lend" disabled={!canOrder || !open} aria-label={`${t("add")} ${item.name_burmese}`} onClick={() => onPick(item)}>
									<span className="p num mm">{t("from_price", { p: Number(item.price) })}</span>
									<span className="pl" aria-hidden="true">
										{inGroup ? <b className="num">{inGroup}</b> : <Icon name="plus" />}
									</span>
								</button>
							</div>
						);
					}
					const inCart = cart.filter((l) => l.menu_item_id === item.id).reduce((s, l) => s + l.quantity, 0);
					const out = item.is_active === false || item.left === 0;
					const cap = addCap(item, cart);
					const blocked = !canOrder || out || (cap < 1 && !inCart);
					// In the cart: "− ฿price +" (Damian, 2026-12-23); the count sits on the plus.
					return (
						<div key={item.id} className={`lrow${inCart ? " has" : ""}${out || item.held ? " out" : ""}`}>
							<button className="lmain" disabled={blocked} onClick={() => onPick(item)}>
								<div className="mmn">
									{dishName(item, lang)}
									{!out && !item.held && item.left != null && item.left <= 5 && <span className="tag2">{t("left", { n: item.left })}</span>}
								</div>
								{out ? <div className="why">{t("sold_out")}</div> : item.held ? <div className="why">{t("on_hold")}</div> : null}
							</button>
							{inCart ? (
								<div className="lstep">
									<button className="pl" aria-label={t("less")} onClick={() => onDrop(item)}>
										<Icon name="minus" />
									</button>
									<span className="p num">฿{Number(item.price)}</span>
									<button className="pl plus" aria-label={t("more")} disabled={!canOrder || out || cap < 1} onClick={() => onPick(item)}>
										<Icon name="plus" />
										<b className="cnt num">{inCart}</b>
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
		<button className="cartbar" onClick={onOpen}>
			<span className="n num">{count}</span>
			<span className="t num">
				฿{total}
			</span>
			<span className="b mm">
				{t("continue")} <Icon name="right" />
			</span>
		</button>
	);
}
