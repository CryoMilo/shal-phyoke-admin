import { useEffect, useRef, useState } from "react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";

// Where the slider settles: the amounts staff already write, so a report still reads "1/2 pot".
// shortcut: one pot at most (Damian: never more is left); an old amount off this list opens as full.
const STOPS = [
	{ at: 1, amount: "1", label: "Full" },
	{ at: 3 / 4, amount: "3/4", label: "3/4" },
	{ at: 2 / 3, amount: "2/3", label: "2/3" },
	{ at: 1 / 2, amount: "1/2", label: "1/2" },
	{ at: 1 / 3, amount: "1/3", label: "1/3" },
	{ at: 1 / 4, amount: "1/4", label: "1/4" },
	{ at: 0, amount: "", label: "Empty" },
];
const nearest = (v) => STOPS.reduce((a, b) => (Math.abs(b.at - v) < Math.abs(a.at - v) ? b : a));

const TOP = 62;
const BOTTOM = 270;
const HEIGHT = 306;
const yOf = (v) => BOTTOM - v * (BOTTOM - TOP);

// The liquid follows the slider with a little weight and sloshes as it moves.
const useLiquid = (target) => {
	const [frame, setFrame] = useState({ level: target, tilt: 0 });
	const s = useRef({ level: target, speed: 0, tilt: 0, swing: 0 });
	useEffect(() => {
		const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		let id;
		let last = performance.now();
		const tick = (now) => {
			const dt = Math.min(0.032, (now - last) / 1000);
			last = now;
			const q = s.current;
			q.speed += ((target - q.level) * 260 - q.speed * 30) * dt;
			q.level += q.speed * dt;
			q.swing += (-q.tilt * 190 - q.swing * 5 + q.speed * 260) * dt;
			q.tilt = Math.max(-7, Math.min(7, q.tilt + q.swing * dt));
			const still = calm || (Math.abs(target - q.level) < 0.001 && Math.abs(q.speed) < 0.01 && Math.abs(q.tilt) < 0.05 && Math.abs(q.swing) < 0.5);
			if (still) Object.assign(q, { level: target, speed: 0, tilt: 0, swing: 0 });
			setFrame({ level: q.level, tilt: q.tilt });
			if (!still) id = requestAnimationFrame(tick);
		};
		id = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(id);
	}, [target]);
	return frame;
};

const Pot = ({ level, tilt }) => {
	const y = yOf(Math.max(0, Math.min(1.01, level)));
	const [l, r] = [y - tilt, y + tilt];
	const wet = Math.min(1, level * 12); // the last drop fades out
	return (
		<svg viewBox={`0 0 220 ${HEIGHT}`} width="220" height={HEIGHT} aria-hidden className="block">
			<defs>
				<linearGradient id="steel" x1="0" x2="1">
					<stop offset="0" stopColor="#aeb4b8" />
					<stop offset=".16" stopColor="#e9ecee" />
					<stop offset=".5" stopColor="#c9ced1" />
					<stop offset=".84" stopColor="#eef0f1" />
					<stop offset="1" stopColor="#a3aaaf" />
				</linearGradient>
				<linearGradient id="inside" x1="0" x2="1">
					<stop offset="0" stopColor="#d9dddf" />
					<stop offset=".35" stopColor="#f5f6f7" />
					<stop offset="1" stopColor="#dde1e3" />
				</linearGradient>
				<linearGradient id="broth" x1="0" x2="1">
					<stop offset="0" stopColor="#b96f1c" />
					<stop offset=".35" stopColor="#dc952f" />
					<stop offset="1" stopColor="#b1671a" />
				</linearGradient>
				<clipPath id="body">
					<path d="M28 40H192V258Q192 278 172 283Q110 294 48 283Q28 278 28 258Z" />
				</clipPath>
			</defs>
			<ellipse cx="110" cy="293" rx="84" ry="7" fill="#000" opacity=".07" />
			<g fill="none" stroke="#a3aaaf" strokeWidth="9" strokeLinecap="round">
				<path d="M24 88H12Q6 88 6 94V116Q6 122 12 122H24" />
				<path d="M196 88H208Q214 88 214 94V116Q214 122 208 122H196" />
			</g>
			<path d="M22 40V260Q22 283 46 288Q110 299 174 288Q198 283 198 260V40Z" fill="url(#steel)" />
			<g clipPath="url(#body)">
				<rect x="28" y="30" width="164" height="264" fill="url(#inside)" />
				<g opacity={wet}>
					<path d={`M28 ${l}V300H192V${r}Z`} fill="url(#broth)" />
					<g transform={`rotate(${(Math.atan2(r - l, 164) * 180) / Math.PI} 110 ${y})`}>
						<ellipse cx="110" cy={y} rx="83" ry="12" fill="#eeb155" />
						<ellipse cx="82" cy={y - 2} rx="13" ry="2.6" fill="#f8cf86" />
						<ellipse cx="132" cy={y + 4} rx="18" ry="2.8" fill="#f8cf86" />
						<ellipse cx="120" cy={y - 6} rx="6" ry="1.5" fill="#f8cf86" />
					</g>
				</g>
				<path d="M46 66V262" stroke="#fff" strokeWidth="9" strokeLinecap="round" opacity=".38" />
			</g>
			<path d="M22 40A88 15 0 0 1 198 40" fill="none" stroke="#b4babd" strokeWidth="6" />
			<path d="M22 40A88 15 0 0 0 198 40" fill="none" stroke="url(#steel)" strokeWidth="8" strokeLinecap="round" />
			<path d="M22 43A88 15 0 0 0 198 43" fill="none" stroke="#8f979c" strokeWidth="1.2" opacity=".6" />
		</svg>
	);
};

// Pot and slider share one height, so the knob sits level with the liquid. Dragging on either moves it.
const PotSlider = ({ name, value, onChange }) => {
	const [drag, setDrag] = useState(null); // the exact spot under the finger; null when let go
	const area = useRef(null);
	const shown = drag ?? value.at;
	const liquid = useLiquid(shown);
	const index = STOPS.indexOf(value);
	const move = (e) => {
		const box = area.current.getBoundingClientRect();
		const v = Math.max(0, Math.min(1, (BOTTOM - (e.clientY - box.top)) / (BOTTOM - TOP)));
		setDrag(v);
		onChange(nearest(v));
	};
	const keys = { ArrowUp: -1, ArrowRight: -1, ArrowDown: 1, ArrowLeft: 1, Home: 99, End: -99 };
	return (
		<div
			ref={area}
			data-vaul-no-drag
			onPointerDown={(e) => {
				if (e.button) return;
				e.currentTarget.setPointerCapture(e.pointerId);
				move(e);
			}}
			onPointerMove={(e) => drag != null && move(e)}
			onPointerUp={() => setDrag(null)}
			onPointerCancel={() => setDrag(null)}
			className="mx-auto flex w-fit cursor-pointer touch-none select-none gap-3"
			style={{ height: HEIGHT }}>
			<Pot {...liquid} />
			<div
				role="slider"
				tabIndex={0}
				aria-orientation="vertical"
				aria-label={`${name} left in the pot`}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={Math.round(value.at * 100)}
				aria-valuetext={value.amount ? `${value.amount} pot` : "Empty"}
				onKeyDown={(e) => {
					if (!(e.key in keys)) return;
					e.preventDefault();
					onChange(STOPS[Math.max(0, Math.min(STOPS.length - 1, index + keys[e.key]))]);
				}}
				className="group relative w-[88px] outline-none">
				<div className="absolute left-4 w-3 rounded-full bg-base-300" style={{ top: TOP, height: BOTTOM - TOP }} />
				<div className="absolute left-4 w-3 rounded-full bg-primary" style={{ top: yOf(shown), height: BOTTOM - yOf(shown) }} />
				{STOPS.map((s) => (
					<span
						key={s.label}
						className={`absolute left-[50px] -translate-y-1/2 text-sm leading-none tabular-nums transition-colors ${s === value ? "font-semibold text-base-content" : "text-muted"}`}
						style={{ top: yOf(s.at) }}>
						{s.label}
					</span>
				))}
				<div
					className={`absolute left-[22px] flex size-9 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-[3px] rounded-full border border-base-300 bg-base-100 shadow-card group-focus-visible:ring-3 group-focus-visible:ring-primary/50 ${drag == null ? "transition-[top] duration-200 ease-press motion-reduce:transition-none" : ""}`}
					style={{ top: yOf(shown) }}>
					<i className="h-0.5 w-3.5 rounded-full bg-base-content/35" />
					<i className="h-0.5 w-3.5 rounded-full bg-base-content/35" />
				</div>
			</div>
		</div>
	);
};

export const PotSheet = ({ item, amount, open, onClose, onDone }) => {
	const [value, setValue] = useState(() => STOPS.find((s) => s.amount === amount) ?? STOPS[0]);
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title={item.name}
			description="Slide to how much is left"
			footer={
				<>
					<Button variant="danger" onClick={onClose}>
						Cancel
					</Button>
					<Button onClick={() => onDone(value.amount ? { state: "left", amount: value.amount } : { state: "out", amount: "" })}>Done</Button>
				</>
			}>
			<p className="mb-1 text-center text-2xl font-semibold leading-[1.7] tabular-nums">{value.amount ? `${value.amount} pot ကျန်` : "ကုန်"}</p>
			<PotSlider name={item.name} value={value} onChange={setValue} />
		</Sheet>
	);
};
