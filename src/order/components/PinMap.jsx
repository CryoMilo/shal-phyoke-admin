import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Other place (Damian, 2026-12-23): a pin the customer drags to their door; OpenStreetMap tiles, free with credit.
const SHOP = [13.7660625, 100.6425625]; // QJ8V+C2 Bangkok
const PIN =
	'<svg width="34" height="44" viewBox="0 0 24 32" aria-hidden="true"><path d="M12 31s-10-10-10-18a10 10 0 0 1 20 0c0 8-10 18-10 18z" fill="#1c1a17"/><circle cx="12" cy="12" r="4" fill="#ffc21a"/></svg>';
const icon = L.divIcon({ className: "pinicon", html: PIN, iconSize: [34, 44], iconAnchor: [17, 42] });

export default function PinMap({ t, onPin, onFail }) {
	const box = useRef(null);
	const locate = useRef(() => {});
	const calls = useRef({ onPin, onFail });
	calls.current = { onPin, onFail };

	useEffect(() => {
		const map = L.map(box.current, { zoomControl: false }).setView(SHOP, 16);
		map.attributionControl.setPrefix(false);
		// OSM refuses tiles with no referrer; the page is no-referrer to keep the token private, so tiles send the site's origin only.
		L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap", referrerPolicy: "strict-origin" }).addTo(map);
		const pin = L.marker(SHOP, { draggable: true, icon, keyboard: false }).addTo(map);
		const put = (ll) => {
			pin.setLatLng(ll);
			calls.current.onPin(ll.lat, ll.lng);
		};
		pin.on("dragend", () => put(pin.getLatLng()));
		map.on("click", (e) => put(e.latlng));
		// The phone's own location; inside Messenger it may be refused or fail, then the pin waits at the shop.
		locate.current = () => {
			if (!navigator.geolocation) return calls.current.onFail();
			navigator.geolocation.getCurrentPosition(
				(p) => {
					const ll = L.latLng(p.coords.latitude, p.coords.longitude);
					map.setView(ll, 17);
					put(ll);
				},
				() => calls.current.onFail(),
				{ enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
			);
		};
		locate.current();
		return () => map.remove();
	}, []);

	return (
		<div className="pinmap">
			<div ref={box} className="pinmap-map" />
			<button type="button" className="locbtn" onClick={() => locate.current()} aria-label={t("my_location")}>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
					<circle cx="12" cy="12" r="4" />
					<path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
				</svg>
			</button>
		</div>
	);
}
