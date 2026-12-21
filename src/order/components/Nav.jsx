import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { LANGS } from "../i18n";

// Damian's navbar (2026-12-21): an envelope lid lifted off the page; its lower edge dips to a point
// under the logo, which sits on it like a wax seal. Back or Coupons on the left, the language globe on the right.
export function Nav({ t, lang, setLang, onBack, onCoupons, coupons = 0 }) {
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
			<div className="lid" aria-hidden="true">
				<svg viewBox="0 0 390 88" preserveAspectRatio="none">
					<path d="M0 0H390V58L195 86L0 58Z" fill="#fffaf0" />
					<path d="M0 58L195 86L390 58" fill="none" stroke="#1c1a17" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
				</svg>
			</div>
			<div className="side l">
				{onBack ? (
					<button className="nbtn" onClick={onBack} aria-label={t("back")}>
						<Icon name="left" />
					</button>
				) : (
					<button className="nbtn" onClick={onCoupons} aria-label={t("coupons")}>
						<Icon name="ticket" />
						{coupons > 0 && <b>{coupons}</b>}
					</button>
				)}
			</div>
			<div className="seal">
				<img src="/logo.svg" alt="Shal Phyoke" />
			</div>
			<div className="side r" ref={box}>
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
