import { useEffect, useState } from "react";
import { LANGS } from "./i18n";
import { OrderStatus } from "./OrderStatus";
import { useTrack } from "./useTrack";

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
	const track = useTrack(token);
	const { data } = track;

	useEffect(() => {
		document.documentElement.lang = lang;
		try {
			localStorage.setItem("track-lang", lang);
		} catch {
			// not remembered; fine
		}
	}, [lang]);

	return (
		<main className="track ostat">
			<nav className="langs" aria-label="Language">
				{LANGS.map((l) => (
					<button key={l.id} type="button" className={l.id === lang ? "on" : ""} aria-pressed={l.id === lang} onClick={() => setLang(l.id)}>
						{l.label}
					</button>
				))}
			</nav>
			<header className="brand">
				<img src="/logo.svg" alt="Shal Phyoke" width="96" height="96" />
				{data?.order_number && <div className="ordno">{data.order_number}</div>}
			</header>
			<OrderStatus lang={lang} track={track} />
		</main>
	);
}
