import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { LANGS } from "../i18n";

// A plain top bar in the page's colours: Back or Coupons on the left, the shop in the middle, the language globe on the right.
export function Nav({ t, lang, setLang, onBack, onCoupons, coupons = 0, onHistory, ongoing = 0 }) {
	const [open, setOpen] = useState(false);
	const box = useRef(null);
	useEffect(() => {
		if (!open) return;
		const close = (e) => !box.current?.contains(e.target) && setOpen(false);
		document.addEventListener("pointerdown", close);
		return () => document.removeEventListener("pointerdown", close);
	}, [open]);
	return (
		<header className="nav">
			{onBack ? (
				<button className="nbtn" onClick={onBack} aria-label={t("back")}>
					<Icon name="left" />
				</button>
			) : (
				<>
					<button className="nbtn" onClick={onCoupons} aria-label={t("coupons")}>
						<Icon name="ticket" />
						{coupons > 0 && <b>{coupons}</b>}
					</button>
					{onHistory && (
						<button className="nbtn" onClick={onHistory} aria-label={ongoing ? t("my_orders_n", { n: ongoing }) : t("my_orders")}>
							<Icon name="clock" />
							{ongoing > 0 && <b>{ongoing}</b>}
						</button>
					)}
				</>
			)}
			<div className="brand">
				<img src="/logo.svg" alt="Shal Phyoke" />
			</div>
			{!onBack && onHistory && <span className="nspace" aria-hidden="true" />}
			<div className="langbox" ref={box}>
				<button className="nbtn" onClick={() => setOpen((o) => !o)} aria-label={t("lang")} aria-expanded={open} aria-haspopup="menu">
					<Icon name="globe" />
				</button>
				{open && (
					<div className="langmenu" role="menu">
						{LANGS.map((l) => (
							<button
								key={l.id}
								role="menuitemradio"
								aria-checked={lang === l.id}
								className={l.id === "my" ? "mm" : ""}
								onClick={() => {
									setLang(l.id);
									setOpen(false);
								}}>
								{l.label}
								{lang === l.id && <Icon name="check" />}
							</button>
						))}
					</div>
				)}
			</div>
		</header>
	);
}
