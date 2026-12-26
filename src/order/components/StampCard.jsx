import { couponText } from "../../utils/couponUtils";

// Damian's real stamp card, lifted off the page. `fresh` stamps press in one after the other. flat: straight, on the coupons page.
const TURNS = [-28, 14, 178, -12, 96, 40, -70, 130, 8, -150];
export function StampCard({ t, stamps, fresh = 0, live = false, flat = false }) {
	const per = stamps?.per ?? 10;
	const card = stamps?.card ?? 0;
	const vars = { per: 100, of: per, v: couponText({ amount: stamps?.value ?? 69, percent: stamps?.percent }) };
	return (
		<div className={`sc${live ? " live" : ""}${flat ? " flat" : ""}`} role="img" aria-label={t("stamps", { n: card, of: per })}>
			<svg className="wave" viewBox="0 0 236 120" aria-hidden="true">
				<path d="M0 0H236V86C204 84 176 116 122 116C70 116 42 94 0 98Z" fill="#f2c12e" />
			</svg>
			<img className="lgo" src="/logo.svg" alt="" />
			<h3>{t("we_value")}</h3>
			<div className="ul" />
			<div className="dots">
				{Array.from({ length: per }, (_, i) => (
					<i key={i} className={i >= card - fresh && i < card ? "new" : ""}>
						{i < card && <img src="/logo.svg" alt="" style={{ "--r": `${TURNS[i % TURNS.length]}deg`, "--d": `${(i - (card - fresh)) * 0.35}s` }} />}
					</i>
				))}
			</div>
			<div className="burst">
				<b>{t("off", vars)}</b>
			</div>
			<div className="how">{t("how", vars)}</div>
		</div>
	);
}
