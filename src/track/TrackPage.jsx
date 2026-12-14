import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import { PaidStamp } from "../components/orders/PaidStamp";
import { LANGS, translate } from "./i18n";
import { trackView } from "./steps";
import { useTrack } from "./useTrack";
import { proofUrl } from "../api/track";
import { calculateWaitingTime } from "../utils/waitingTimeUtils";
import { formatBaht } from "../utils/money";
import { formatBangkokTime } from "../utils/dateUtils";

// The shop's public links. No address line yet: the map link shows where to pick up.
const SHOP = {
	messenger: "https://m.me/351949314675741",
	maps: "https://maps.app.goo.gl/9U58C7eLYQoP6RYi6",
	address: null,
};

const HERO = {
	cooking: { tone: "y" },
	ready: { tone: "g", art: "🛍️" },
	packed: { tone: "g", art: "🥡" },
	on_the_way: { tone: "b" },
	picked_up: { tone: "b" },
	delivered: { tone: "g", done: true },
	collected: { tone: "g", done: true },
};

const time = (t) => (t ? formatBangkokTime(t) : "");

// Item lines with their extras, combo members and notes, named in the page's language.
const linesOf = (lines, lang) => {
	const name = (l) => (lang === "my" ? l.name_burmese : l.name_english || l.name_burmese);
	return lines
		.filter((l) => l.kind === "item")
		.map((l) => {
			const kids = lines.filter((c) => c.parent_line_id === l.id).sort((a, b) => a.position - b.position);
			// A combo's dishes read "• 2× Pe kyaw (note)"; extras "+ Egg".
			const kid = (c) =>
				c.kind === "combo_member"
					? `• ${c.quantity > 1 ? `${c.quantity}× ` : ""}${name(c)}${c.note ? ` (${c.note})` : ""}`
					: `+ ${name(c)}`;
			return {
				id: l.id,
				label: `${l.quantity}x`,
				name: name(l),
				notes: [...kids.map(kid), ...(l.note ? [`+ ${l.note}`] : [])],
				total: kids.reduce((s, c) => s + Number(c.line_total), Number(l.line_total)),
			};
		});
};

function MessengerIcon() {
	return (
		<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
			<path fill="#0866ff" d="M12 2C6.36 2 2 6.13 2 11.7c0 2.91 1.19 5.44 3.14 7.17.16.14.26.35.27.57l.05 1.78a.8.8 0 0 0 1.12.71l1.98-.88a.8.8 0 0 1 .53-.04c.91.25 1.87.38 2.91.38 5.64 0 10-4.13 10-9.7S17.64 2 12 2Z" />
			<path fill="#fff" d="m5.99 14.54 2.94-4.66a1.5 1.5 0 0 1 2.17-.4l2.34 1.75a.6.6 0 0 0 .72 0l3.16-2.4c.42-.32.97.18.69.63l-2.94 4.66a1.5 1.5 0 0 1-2.17.4l-2.34-1.75a.6.6 0 0 0-.72 0l-3.16 2.4c-.42.32-.97-.18-.69-.63Z" />
		</svg>
	);
}

function Messenger({ t }) {
	if (!SHOP.messenger) return null;
	return (
		<a className="btn w" href={SHOP.messenger} target="_blank" rel="noreferrer">
			<MessengerIcon />
			{t("messenger")}
		</a>
	);
}

function Confetti() {
	const colors = ["#e0321f", "#f2c12e", "#2c8073", "#1f1a14"];
	return Array.from({ length: 14 }, (_, i) => (
		<i key={i} className="conf" style={{ left: `${i * 7 + 2}%`, background: colors[i % 4], animationDelay: `${(i % 5) * 0.35}s` }} />
	));
}

// Drawn, facing the way it rides (the emoji scooters face backwards).
function Scooter() {
	return (
		<svg className="bike" viewBox="0 0 64 48" width="72" height="54" aria-hidden="true">
			<g stroke="#1f1a14" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
				<rect x="7" y="6" width="20" height="15" rx="3" fill="#f2c12e" />
				<path d="M4 34c0-7 6-11 14-11h18l4 11Z" fill="#2c8073" />
				<path d="M36 34h10M46 34l6-22M48 12h8" fill="none" />
				<circle cx="55" cy="17" r="2.5" fill="#f2c12e" />
				<circle cx="14" cy="38" r="7.5" fill="#fffaf0" />
				<circle cx="52" cy="38" r="7.5" fill="#fffaf0" />
			</g>
		</svg>
	);
}

function Hero({ o, view, t }) {
	const hero = HERO[view.hero];
	const sub = {
		cooking: t("hero_cooking_sub"),
		ready: t("hero_ready_sub"),
		packed: t("hero_packed_sub"),
		on_the_way: o.rider ? t("hero_on_the_way_rider", { rider: o.rider, time: time(o.out_for_delivery_at) }) : t("hero_on_the_way_sub", { time: time(o.out_for_delivery_at) }),
		picked_up: t("hero_picked_up_sub", { time: time(o.out_for_delivery_at) }),
		delivered: t("hero_delivered_sub", { time: time(o.closed_at) }),
		collected: t("hero_collected_sub"),
	}[view.hero];
	const range = view.hero === "cooking" && calculateWaitingTime(o.kitchen || []).timeWindow.match(/\d+/g)?.join("–");
	return (
		<section className={`card hero ${hero.tone}`}>
			{hero.done ? (
				<>
					<Confetti />
					<div className="check">
						<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" aria-hidden="true">
							<path d="m5 12 5 5 9-10" />
						</svg>
					</div>
				</>
			) : (
				<div className="art" aria-hidden="true">
					{view.hero === "cooking" ? (
						<>
							<span className="steam" />
							<span className="wok">{view.takeaway ? "🍜" : "🍳"}</span>
						</>
					) : view.hero === "ready" || view.hero === "packed" ? (
						<span className="bag">{hero.art}</span>
					) : (
						<>
							<div className="road" />
							<Scooter />
						</>
					)}
				</div>
			)}
			<h1>{t(`hero_${view.hero}`)}</h1>
			<p>{sub}</p>
			{range && <span className="eta">{t("eta", { range })}</span>}
		</section>
	);
}

function Steps({ view, t }) {
	return (
		<section className="card">
			<div className="lbl">{t("progress")}</div>
			<ol className="steps">
				{view.steps.map((s, i) => (
					<li key={s.key} className={`st ${s.state}`}>
						<div className="dot">{s.state === "done" ? "✓" : i + 1}</div>
						<div>
							<b>{s.key === "pay" ? t("step_pay", { amount: formatBaht(s.amount) }) : t(`step_${s.key}`)}</b>
							<small>{s.key === "pay" ? t(view.takeaway ? "step_pay_shop" : "step_pay_rider") : s.state === "done" ? time(s.time) : ""}</small>
						</div>
					</li>
				))}
			</ol>
		</section>
	);
}

function Proof({ o, view, t }) {
	if (!o.proof_path) return null;
	const title = t(view.rider ? "proof_pickup" : "proof_delivery");
	const src = proofUrl(o.proof_path);
	return (
		<section className="card">
			<div className="lbl">{title}</div>
			<a className="photo" href={src} target="_blank" rel="noreferrer">
				<img src={src} alt={title} />
			</a>
			<div className="note">{t("proof_note")}</div>
		</section>
	);
}

function Order({ o, lang, t }) {
	const money = (n) => formatBaht(n);
	return (
		<section className="card">
			<div className="lbl">{t("your_order")}</div>
			{linesOf(o.lines || [], lang).map((l) => (
				<div key={l.id} className="it">
					<span>
						{l.label} <span>{l.name}</span>
						{l.notes.map((n, i) => (
							<small key={i}>{n}</small>
						))}
					</span>
					<span>{money(l.total)}</span>
				</div>
			))}
			<div className="tot">
				<span>{t("subtotal")}</span>
				<span>{money(o.subtotal)}</span>
			</div>
			{Number(o.discount_amount) > 0 && (
				<div className="tot">
					<span>{t("discount")}</span>
					<span>-{money(o.discount_amount)}</span>
				</div>
			)}
			{Number(o.delivery_fee) > 0 && (
				<div className="tot">
					<span>{t("delivery_fee")}</span>
					<span>{money(o.delivery_fee)}</span>
				</div>
			)}
			<div className="tot big">
				<span>
					{t("total")}
				</span>
				<span className="paid">
					{o.payment_status === "paid" && <PaidStamp method={o.payment_method} size={58} />}
					{money(o.total_amount)}
				</span>
			</div>
		</section>
	);
}

function Place({ o, view, t }) {
	if (view.takeaway) {
		if (!SHOP.address && !SHOP.maps) return null;
		return (
			<section className="card">
				<div className="lbl">{t("pickup_at")}</div>
				{SHOP.address && <div className="addr">{SHOP.address}</div>}
				{SHOP.maps && (
					<a className="btn y" href={SHOP.maps} target="_blank" rel="noreferrer">
						{t("open_maps")}
					</a>
				)}
			</section>
		);
	}
	if (!o.building_info && !o.delivery_address) return null;
	return (
		<section className="card">
			<div className="lbl">{t("delivering_to")}</div>
			<div className="addr">
				{o.building_info && (
					<>
						<small>{t("building")}</small>
						{o.building_info}
					</>
				)}
				{o.delivery_address && (
					<>
						<small className="gap">{t("address")}</small>
						{o.delivery_address}
					</>
				)}
			</div>
		</section>
	);
}

// No live updates: the customer taps Refresh to see the latest.
function RefreshBar({ track, t }) {
	return (
		<div className="refresh">
			<button type="button" className="btn w" onClick={track.refresh} disabled={track.busy}>
				<RotateCw size={18} strokeWidth={2.5} className={track.busy ? "spin" : ""} aria-hidden="true" />
				{t("refresh")}
			</button>
			<small>{track.failed ? t("error") : t("updated", { time: time(track.checkedAt) })}</small>
		</div>
	);
}

function OpenOrder({ o, lang, t, track }) {
	const view = trackView(o);
	return (
		<>
			<Hero o={o} view={view} t={t} />
			<RefreshBar track={track} t={t} />
			{o.ride_link && (
				<a className={`btn ${view.rideApp === "Grab" ? "grab" : view.rideApp === "Bolt" ? "bolt" : "y"}`} href={o.ride_link} target="_blank" rel="noreferrer">
					{view.rideApp ? t("track_rider", { app: view.rideApp }) : t("track_rider_plain")}
				</a>
			)}
			<Proof o={o} view={view} t={t} />
			<Steps view={view} t={t} />
			<Order o={o} lang={lang} t={t} />
			<Place o={o} view={view} t={t} />
			<Messenger t={t} />
		</>
	);
}

function Notice({ icon, title, sub, t }) {
	return (
		<>
			<section className="card exp">
				<div className="big-emoji" aria-hidden="true">
					{icon}
				</div>
				<h1>{title}</h1>
				{sub && <p>{sub}</p>}
			</section>
			<Messenger t={t} />
		</>
	);
}

// Messenger's and other in-app browsers can block storage; the page still opens, in Burmese.
const savedLang = () => {
	try {
		const l = localStorage.getItem("track-lang");
		return LANGS.some((x) => x.id === l) ? l : "my";
	} catch {
		return "my";
	}
};

export default function TrackPage({ token }) {
	const [lang, setLang] = useState(savedLang);
	const t = (key, vars) => translate(lang, key, vars);
	const track = useTrack(token);
	const { status, data } = track;

	useEffect(() => {
		document.documentElement.lang = lang;
		try {
			localStorage.setItem("track-lang", lang);
		} catch {
			// not remembered; fine
		}
	}, [lang]);

	let body;
	if (status === "loading") body = <div className="loading">{t("loading")}</div>;
	else if (status === "error")
		body = (
			<section className="card exp">
				<div className="big-emoji" aria-hidden="true">📡</div>
				<h1>{t("error")}</h1>
				<button type="button" className="btn y" onClick={track.refresh}>
					{t("retry")}
				</button>
			</section>
		);
	else if (status === "missing") body = <Notice icon="🔍" title={t("not_found")} sub={t("not_found_sub")} t={t} />;
	else if (data.state === "expired") body = <Notice icon="⏳" title={t("expired")} sub={t("expired_sub")} t={t} />;
	else body = <OpenOrder o={data} lang={lang} t={t} track={track} />;

	return (
		<main className="track">
			<nav className="langs" aria-label="Language">
				{LANGS.map((l) => (
					<button key={l.id} type="button" className={l.id === lang ? "on" : ""} aria-pressed={l.id === lang} onClick={() => setLang(l.id)}>
						{l.label}
					</button>
				))}
			</nav>
			<header className="brand">
				<img src="/logo.svg" alt="" width="96" height="96" />
				<div className="logo">Shal Phyoke</div>
				{data?.order_number && <div className="ordno">{data.order_number}</div>}
			</header>
			{body}
		</main>
	);
}
