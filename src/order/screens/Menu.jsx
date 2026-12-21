import { useState } from "react";
import { Icon } from "../components/Icon";
import { pictureUrl } from "../../api/orderPage";
import { addCap, catTitle, categoryColour, dishName } from "../logic";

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
						<em className="mm">{t("dishes", { n: items.filter((x) => x.category === c).length })}</em>
					</div>
				</button>
			))}
		</main>
	);
}

export function Category({ t, lang, cat, cats, items, popular, cart, canOrder, onCategory, onPick }) {
	const list = cat === "popular" ? popular : items.filter((i) => i.category === cat);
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
					const inCart = cart.filter((l) => l.menu_item_id === item.id).reduce((s, l) => s + l.quantity, 0);
					const out = item.is_active === false || item.left === 0;
					const cap = addCap(item, cart);
					const options = item.extras.length > 0 || item.steps.length > 0 || item.requires_addon;
					return (
						<button
							key={item.id}
							className={`lrow${inCart ? " has" : ""}${out || item.held ? " out" : ""}`}
							disabled={!canOrder || out || (cap < 1 && !inCart)}
							onClick={() => onPick(item)}>
							<div>
								<div className="mmn">
									{dishName(item, lang)}
									{!out && !item.held && item.left != null && item.left <= 5 && <span className="tag2">{t("left", { n: item.left })}</span>}
								</div>
								{out ? (
									<div className="why">{t("sold_out")}</div>
								) : item.held ? (
									<div className="why">{t("on_hold")}</div>
								) : (
									options && <div className="opts">{t("add_ons")}</div>
								)}
							</div>
							<span className="p num">฿{Number(item.price)}</span>
							<span className="pl" aria-hidden="true">
								{inCart ? <span className="num">{inCart}</span> : <Icon name="plus" />}
							</span>
						</button>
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
				<small className="mm">{t("items", { n: count })}</small>
			</span>
			<span className="b mm">
				{t("continue")} <Icon name="right" />
			</span>
		</button>
	);
}
