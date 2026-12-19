// The Dashboard's charts, drawn as plain SVG to match the approved mockup
// (docs/overhaul/assets/dashboard-v1.html): ink marks, yellow for "now", grey for comparisons.
import { cumulative } from "../../utils/dashboardLogic";
import { formatBaht } from "../../utils/money";

const INK = "#1f1f1f";
const NOW = "#f5c518";
const MUTED = "#6f6f6f";
const GRID = "#efefef";
const BASE = "#e2e2e2";
const GAIN = "#2f9e6e";
const LOSS = "#e5604f";

// A round top for the axis: 1, 2, 2.5 or 5 times a power of ten.
const niceMax = (v) => {
	if (!(v > 0)) return 1000;
	const mag = 10 ** Math.floor(Math.log10(v));
	return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= v);
};
const short = (v) => (v >= 1000 ? `${+(v / 1000).toFixed(1)}K` : String(v));

// A column with a 4px rounded top and a square foot on the baseline.
const Col = ({ x, w, top, base, fill, title }) => {
	const r = Math.min(4, (base - top) / 2);
	if (!(base - top > 0)) return null;
	return (
		<path d={`M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`} fill={fill}>
			<title>{title}</title>
		</path>
	);
};

const YAxis = ({ ticks, y, left, right }) =>
	ticks.map((v) => (
		<g key={v}>
			<line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={v ? GRID : BASE} />
			<text x={left - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill={MUTED}>
				{short(v)}
			</text>
		</g>
	));

const hourLabel = (h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

// Sales through the day: today (wash, line and a dot at now) against last week's same weekday.
export const SalesLine = ({ today, lastWeek, nowHour, compact = false }) => {
	const W = 640, H = compact ? 170 : 200, top = 14, base = H - 22, left = 34, right = 70;
	const end = nowHour == null ? 21 : Math.min(Math.max(nowHour, 9), 21);
	const tc = cumulative(today), lc = cumulative(lastWeek);
	const pts = (cum, upTo) => {
		const out = [[9, 0]];
		for (let i = 0; i < cum.length && 10 + i <= upTo; i++) out.push([10 + i, cum[i]]);
		const idx = Math.min(Math.floor(upTo) - 9, cum.length - 1);
		if (upTo % 1 && idx >= 0) out.push([upTo, cum[idx]]);
		return out;
	};
	const t = pts(tc, end), l = pts(lc, 21);
	const top_ = niceMax(Math.max(...tc, ...lc));
	const x = (h) => left + ((h - 9) / 12) * (W - left - right);
	const y = (v) => base - (v / top_) * (base - top);
	const line = (p) => p.map(([h, v]) => `${x(h)},${y(v)}`).join(" ");
	const [eh, ev] = t.at(-1);
	const [lh, lv] = l.at(-1);
	const empty = !tc.at(-1);
	return (
		<svg className="block w-full overflow-visible" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sales through the day against the same day last week">
			<YAxis ticks={[0, top_ / 2, top_]} y={y} left={left} right={W - right} />
			{[9, 12, 15, 18, 21].map((h) => (
				<text key={h} x={x(h)} y={H - 4} textAnchor="middle" fontSize={11} fill={MUTED}>
					{h}:00
				</text>
			))}
			<polyline points={line(l)} fill="none" stroke="#c4c4c4" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
			<text x={x(lh) + 6} y={y(lv) + 4} fontSize={12} fill={MUTED}>
				Last week
			</text>
			{empty ? (
				<text x={(left + W - right) / 2} y={(top + base) / 2} textAnchor="middle" fontSize={13} fill={MUTED}>
					No sales yet
				</text>
			) : (
				<>
					<polygon points={`${x(9)},${base} ${line(t)} ${x(eh)},${base}`} fill={INK} fillOpacity={0.06} />
					<polyline points={line(t)} fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
					<line x1={x(eh)} x2={x(eh)} y1={y(ev) + 8} y2={base} stroke={INK} strokeOpacity={0.25} strokeDasharray="2 3" />
					<circle cx={x(eh)} cy={y(ev)} r={5.5} fill={NOW} stroke="#fff" strokeWidth={2} />
					<text x={x(eh) + 10} y={y(ev) + 4} fontSize={12} fontWeight={600} fill={INK}>
						{nowHour == null ? "Day" : "Today"}
					</text>
				</>
			)}
			{t.map(([h, v]) => (
				<circle key={`t${h}`} cx={x(h)} cy={y(v)} r={10} fill="transparent">
					<title>{`${hourLabel(h)} · ${formatBaht(v)}`}</title>
				</circle>
			))}
			{l.map(([h, v]) => (
				<circle key={`l${h}`} cx={x(h)} cy={y(v)} r={10} fill="transparent">
					<title>{`${hourLabel(h)} · last week ${formatBaht(v)}`}</title>
				</circle>
			))}
		</svg>
	);
};

// Sales per hour with a grey tick for the usual same weekday; the current hour in yellow.
export const HourBars = ({ hours, nowHour, compact = false }) => {
	const W = 640, H = compact ? 180 : 190, top = 10, base = H - 22, left = 34;
	const slot = (W - left) / hours.length, bw = compact ? 22 : 24;
	const top_ = niceMax(Math.max(...hours.flatMap((h) => [h.today, h.usual])));
	const y = (v) => base - (v / top_) * (base - top);
	const nowH = nowHour == null ? null : Math.floor(nowHour);
	return (
		<svg className="block w-full overflow-visible" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sales per hour against a usual day">
			<YAxis ticks={[0, top_ / 2, top_]} y={y} left={left} right={W} />
			{hours.map((r, i) => {
				const cx = left + slot * i + slot / 2;
				const future = nowH != null && r.h > nowH;
				const live = r.h === nowH;
				return (
					<g key={r.h}>
						{!future && r.today > 0 && (
							<Col
								x={cx - bw / 2}
								w={bw}
								top={y(r.today)}
								base={base}
								fill={live ? NOW : INK}
								title={`${r.h}:00 · today ${formatBaht(r.today)}${live ? " so far" : ""} · usual ${formatBaht(r.usual)}`}
							/>
						)}
						{r.usual > 0 && <line x1={cx - bw / 2 - 5} x2={cx + bw / 2 + 5} y1={y(r.usual)} y2={y(r.usual)} stroke="#9a9a9a" strokeWidth={2} strokeLinecap="round" />}
						{live && (
							<text x={cx} y={y(Math.max(r.today, r.usual)) - 8} textAnchor="middle" fontSize={11} fontWeight={600} fill={INK}>
								now
							</text>
						)}
						{i % (compact ? 3 : 2) === 0 && (
							<text x={cx} y={H - 4} textAnchor="middle" fontSize={11} fill={MUTED}>
								{r.h}:00
							</text>
						)}
					</g>
				);
			})}
		</svg>
	);
};

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];

// One column per day for two weeks; closed days show a dash, the last day is yellow, a dashed average.
export const DayColumns = ({ days, compact = false }) => {
	const W = 640, H = compact ? 190 : 200, top = 22, base = H - 34, left = 34;
	const slot = (W - left) / days.length, bw = Math.min(24, slot - 8);
	const open = days.slice(0, -1).filter((d) => d.sales != null);
	const avg = open.length ? Math.round(open.reduce((t, d) => t + Number(d.sales), 0) / open.length / 100) * 100 : 0;
	const top_ = niceMax(Math.max(...days.map((d) => Number(d.sales) || 0)) * 1.1);
	const y = (v) => base - (v / top_) * (base - top);
	const best = days.reduce((a, b) => ((Number(b.sales) || 0) > (Number(a.sales) || 0) ? b : a), days[0]);
	return (
		<svg className="block w-full overflow-visible" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sales per day for the last two weeks">
			<YAxis ticks={[0, top_ / 2, top_]} y={y} left={left} right={W} />
			{days.map((d, i) => {
				const cx = left + slot * i + slot / 2;
				const last = i === days.length - 1;
				const date = new Date(`${d.day}T00:00:00`);
				const v = Number(d.sales);
				return (
					<g key={d.day}>
						{d.sales == null ? (
							<text x={cx} y={base - 6} textAnchor="middle" fontSize={10} fill="#b0b0b0">
								—
							</text>
						) : (
							<Col x={cx - bw / 2} w={bw} top={y(v)} base={base} fill={last ? NOW : INK} title={`${date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · ${formatBaht(v)}${last ? " so far" : ""}`} />
						)}
						<text x={cx} y={H - 18} textAnchor="middle" fontSize={11} fill={last ? INK : MUTED} fontWeight={last ? 600 : 400}>
							{date.getDate()}
						</text>
						{(!compact || i % 2 === 0 || last) && (
							<text x={cx} y={H - 4} textAnchor="middle" fontSize={10} fill="#9a9a9a">
								{WEEKDAY[date.getDay()]}
							</text>
						)}
						{d === best && v > 0 && (
							<text x={cx} y={y(v) - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill={INK}>
								{formatBaht(v)}
							</text>
						)}
					</g>
				);
			})}
			{avg > 0 && (
				<>
					<line x1={left} x2={W - 2} y1={y(avg)} y2={y(avg)} stroke={MUTED} strokeWidth={1.5} strokeDasharray="6 4" />
					<text x={left + 2} y={y(avg) - 6} fontSize={11} fill={MUTED}>
						average {formatBaht(avg)}
					</text>
				</>
			)}
		</svg>
	);
};

// Ranked dishes as thin horizontal bars with the count at the tip.
export const DishBars = ({ dishes }) => {
	const max = Math.max(1, ...dishes.map((d) => d.quantity));
	return (
		<div>
			{dishes.map((d) => (
				<div key={d.name} className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-2.5 py-1.5">
					<span className="truncate text-[13.5px]">{d.name}</span>
					<div className="flex h-[22px] items-center" title={`${d.name} · ${d.quantity} sold`}>
						<i className="h-3.5 rounded-r bg-[#1f1f1f]" style={{ width: `${(d.quantity / max) * 82}%` }} />
						<b className="ml-1.5 text-[12.5px] font-semibold tabular-nums">{d.quantity}</b>
					</div>
				</div>
			))}
		</div>
	);
};

// A thin 8px bar split into parts, with a legend.
export const SplitBar = ({ parts }) => (
	<>
		<div className="mt-3 mb-[7px] flex h-2 gap-0.5">
			{parts.filter((p) => p.value > 0).map((p) => (
				<i key={p.label} className="rounded" style={{ flex: p.value, background: p.color }} title={`${p.label} ${formatBaht(p.value)}`} />
			))}
		</div>
		<Legend items={parts.map((p) => ({ color: p.color, text: `${p.label} ${formatBaht(p.value)}` }))} />
	</>
);

export const Legend = ({ items }) => (
	<div className="flex flex-wrap gap-3.5 text-[12.5px] text-muted">
		{items.map((it) => (
			<span key={it.text}>
				<i className="mr-[5px] inline-block h-2.5 w-2.5 rounded-[3px] align-[-1px]" style={{ background: it.color }} />
				{it.text}
			</span>
		))}
	</div>
);

// Estimated sales split into overheads, daily expenses and profit; a loss draws no profit block.
export const TallBar = ({ sales, overheads, expenses, profit }) => {
	const total = Math.max(overheads + expenses + Math.max(profit, 0), 1);
	const pct = (v) => Math.round((v / total) * 100);
	const block = (v, bg, color, label, title) =>
		v > 0 && (
			<i className="flex min-w-0 items-center overflow-hidden rounded pl-2 text-xs font-semibold whitespace-nowrap not-italic" style={{ flex: v, background: bg, color }} title={title}>
				{pct(v) >= 10 ? label : ""}
			</i>
		);
	return (
		<>
			<div className="my-3 mb-2 flex h-7 gap-0.5" role="img" aria-label={`Estimated sales ${formatBaht(sales)}: overheads ${formatBaht(overheads)}, daily expenses ${formatBaht(expenses)}, ${profit < 0 ? "loss" : "profit"} ${formatBaht(Math.abs(profit))}`}>
				{block(overheads, INK, "#fff", `Overheads ${short(Math.round(overheads))}`.replace(/(\d)/, "฿$1"), `Overheads ${formatBaht(overheads)} (${pct(overheads)}%)`)}
				{block(expenses, "#d4d4d4", INK, `฿${short(Math.round(expenses))}`, `Daily expenses ${formatBaht(expenses)} (${pct(expenses)}%)`)}
				{block(profit, GAIN, "#fff", "", `Profit ${formatBaht(profit)} (${pct(profit)}%)`)}
			</div>
			<Legend
				items={[
					{ color: INK, text: "Overheads (on pace)" },
					{ color: "#d4d4d4", text: "Daily expenses" },
					profit < 0 ? { color: LOSS, text: `Loss ${formatBaht(-profit)}` } : { color: GAIN, text: `Profit ${formatBaht(profit)}` },
				]}
			/>
		</>
	);
};

// Bolt (left, red when it lost money) against in-house (right, green when it made money).
export const NetBar = ({ bolt, home }) => {
	const max = Math.max(Math.abs(bolt), Math.abs(home), 1);
	const side = (v) => ({ width: `${(Math.abs(v) / max) * 100}%`, background: v < 0 ? LOSS : GAIN });
	return (
		<div className="mt-2.5 mb-1 grid grid-cols-[minmax(0,1fr)_2px_minmax(0,1fr)] items-center">
			<div className="flex justify-end">
				<i className="h-[18px] rounded-l" style={side(bolt)} title={`Bolt ${formatBaht(bolt)}`} />
			</div>
			<div className="h-[46px] bg-[#d6d6d6]" />
			<div className="flex">
				<i className="h-[18px] rounded-r" style={side(home)} title={`In-house ${formatBaht(home)}`} />
			</div>
		</div>
	);
};

// The saved Overheads pace chart: paid through the month against the estimate's straight pace.
export const PaceChart = ({ points, estimate, onPace, daysInMonth, today, monthLabel, todayLabel = "today" }) => {
	const top_ = Math.max(estimate, onPace, points.at(-1)?.spent ?? 0) * 1.05 || 1;
	const x = (d) => ((d - 1) / Math.max(daysInMonth - 1, 1)) * 600;
	const y = (v) => 155 - (v / top_) * 137;
	const line = [[1, 0], ...points.map((p) => [p.day, p.spent])].map(([d, v]) => `${x(d)},${y(v)}`).join(" ");
	const [nd, nv] = [today, points.at(-1)?.spent ?? 0];
	return (
		<svg viewBox="0 0 600 170" style={{ width: "100%", marginTop: 10 }} aria-hidden="true">
			<line x1="0" y1="155" x2="600" y2={y(estimate)} stroke="#cfcfcf" strokeDasharray="5 5" />
			<text x="598" y="14" textAnchor="end" fontSize="11" fill="#6f6f6f">
				estimate pace
			</text>
			<polyline points={line} fill="none" stroke="#1f1f1f" strokeWidth="2.5" />
			<polyline points={`${x(nd)},${y(nv)} 600,${y(onPace)}`} fill="none" stroke="#1f1f1f" strokeWidth="1.5" strokeDasharray="2 4" />
			<circle cx={x(nd)} cy={y(nv)} r="5" fill="#f5c518" stroke="#1f1f1f" />
			<line x1="0" y1="164" x2="600" y2="164" stroke="#ebebeb" />
			<text x="0" y="170" fontSize="10" fill="#6f6f6f">
				1 {monthLabel}
			</text>
			<text x={x(nd)} y="170" fontSize="10" fill="#6f6f6f" textAnchor="middle">
				{todayLabel}
			</text>
			<text x="600" y="170" fontSize="10" fill="#6f6f6f" textAnchor="end">
				{daysInMonth} {monthLabel}
			</text>
		</svg>
	);
};
