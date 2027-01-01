import { useRef } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Minus, Plus } from "lucide-react";
import { useShellHeader } from "../shell/useShellHeader";
import { TopBarAction } from "../shell/TopBarAction";
import { BOLD_LINE, BOT_NAMES } from "../../../supabase/functions/telegram/templates.ts";
import latte from "../../assets/bots/latte.png";
import cocoa from "../../assets/bots/cocoa.png";
import mint from "../../assets/bots/mint.png";
import wobble from "../../assets/bots/wobble.png";

// The pieces of Settings (docs/overhaul/assets/settings-v1.html): grouped cards of rows, switches, steppers,
// the bots' faces, and the text box that shows {blanks} as yellow chips.

const FACES = { latte, cocoa, mint, wobble };
export const BotFace = ({ bot, size = 30, dim = false }) => (
	<img
		src={FACES[bot]}
		alt={BOT_NAMES[bot]}
		style={{ width: size, height: size }}
		className={`shrink-0 rounded-full object-cover ${dim ? "opacity-60" : ""}`}
	/>
);

// A nested Settings page: back to Settings in the phone top bar, "Settings / Title" on computers.
export const SettingsPage = ({ title, action, help, children }) => {
	useShellHeader({ backTo: "/settings", backLabel: "Settings", title });
	return (
		<div className="mx-auto max-w-xl pb-10">
			<div className="mb-2 hidden items-center gap-2 lg:flex">
				<Link to="/settings" className="text-[15px] text-muted hover:text-base-content">
					Settings
				</Link>
				<span className="text-muted">/</span>
				<h1 className="text-xl font-semibold">{title}</h1>
				{action && <div className="ml-auto">{action}</div>}
			</div>
			{action && <TopBarAction inline={false}>{action}</TopBarAction>}
			{help && <p className="px-1 pt-0.5 text-[12.5px] leading-snug text-muted">{help}</p>}
			{children}
		</div>
	);
};

// bare: the content sits on the page (a preview), not in a card.
// action: a button beside the title. sub: a line under it ("" for none). Either gives the larger title.
export const Group = ({ title, sub, action, help, bare = false, children }) => (
	<section className="mt-4 first:mt-1">
		{action || sub != null ? (
			<div className="mx-1 mb-2 flex items-center justify-between gap-4">
				<div>
					<h2 className="text-[15px] font-semibold">{title}</h2>
					{sub && <p className="text-sm text-muted">{sub}</p>}
				</div>
				{action}
			</div>
		) : (
			<h2 className="mx-1 mb-1 text-[13px] font-semibold text-muted">{title}</h2>
		)}
		{bare ? children : <div className="overflow-hidden rounded-xl bg-base-100 shadow-card">{children}</div>}
		{help && <p className="px-1 pt-1.5 text-[12.5px] leading-snug text-muted">{help}</p>}
	</section>
);

export const IconTile = ({ icon }) => {
	const Icon = icon;
	return (
		<span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-base-200">
			<Icon size={17} aria-hidden />
		</span>
	);
};

// A row: lead (icon or face), title and subtitle, and on the right either a control (end) or a chevron when it opens something.
// The tappable part is its own button, so a switch at the end stays a separate control. value: a short read-only figure on the right.
export const Row = ({ lead, title, sub, value, end, onClick, muted = false }) => {
	const body = (
		<>
			{lead}
			<span className="min-w-0 flex-1">
				<span className={`block text-[15px] ${muted ? "text-muted" : ""}`}>{title}</span>
				{sub && <span className="mt-px block truncate text-[13px] text-muted">{sub}</span>}
			</span>
			{value != null && <span className="shrink-0 text-sm tabular-nums text-muted">{value}</span>}
		</>
	);
	return (
		<div className="flex min-h-[52px] items-center gap-3 border-t border-base-200 px-4 first:border-0">
			{onClick ? (
				<button type="button" onClick={onClick} className="press flex min-w-0 flex-1 items-center gap-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary">
					{body}
					{!end && <ChevronRight size={16} strokeWidth={2.5} className="shrink-0 text-base-content/30" aria-hidden />}
				</button>
			) : (
				<div className="flex min-w-0 flex-1 items-center gap-3 py-2">{body}</div>
			)}
			{end}
		</div>
	);
};

export const Tag = ({ isNew = false, children }) => (
	<span
		className={`mr-1 inline-flex h-5 items-center rounded-full px-[7px] align-middle text-[11.5px] font-semibold ${
			isNew ? "bg-warning/30 text-primary-content" : "bg-base-200 text-muted"
		}`}>
		{children}
	</span>
);

export const Switch = ({ on, onChange, label, disabled }) => (
	<button
		type="button"
		role="switch"
		aria-checked={on}
		aria-label={label}
		disabled={disabled}
		onClick={() => onChange(!on)}
		className={`relative h-7 w-[46px] shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 ${
			on ? "bg-success" : "bg-base-300"
		}`}>
		<span className={`absolute top-[3px] size-[22px] rounded-full bg-white shadow-raised transition-all ${on ? "left-[21px]" : "left-[3px]"}`} />
	</button>
);

export const Stepper = ({ value, onChange, min, max, step = 1, label, unit = "min" }) => (
	<div className="flex h-9 shrink-0 items-center overflow-hidden rounded-lg border border-base-300">
		<button type="button" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} className="press grid h-full w-[34px] place-items-center text-muted disabled:opacity-40">
			<Minus size={16} aria-hidden />
		</button>
		<b className="grid h-full min-w-14 place-items-center border-x border-base-300 px-2.5 text-sm font-medium tabular-nums">
			{value} {unit}
		</b>
		<button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} className="press grid h-full w-[34px] place-items-center text-muted disabled:opacity-40">
			<Plus size={16} aria-hidden />
		</button>
	</div>
);

const BLANK = /(\{[a-z_]+\})/g;
const blankLabel = (b) => b.replace(/_/g, " ");

// A textarea whose {blanks} show as chips: a mirror behind the text carries the highlights and sets the height.
// Unknown blanks are red. The chips below put a blank in at the cursor.
export const BlankText = ({ id, value, onChange, blanks, wrong = [], minRows = 4 }) => {
	const ref = useRef(null);
	const insert = (b) => {
		const el = ref.current;
		const at = el?.selectionStart ?? value.length;
		const end = el?.selectionEnd ?? at;
		const token = `{${b}}`;
		onChange(value.slice(0, at) + token + value.slice(end));
		requestAnimationFrame(() => {
			el?.focus();
			el?.setSelectionRange(at + token.length, at + token.length);
		});
	};
	const box = "whitespace-pre-wrap break-words px-3 py-2.5 text-[15px] leading-relaxed";
	return (
		<>
			<div className={`relative rounded-field border bg-base-100 focus-within:ring-3 ${wrong.length ? "border-error focus-within:ring-error/15" : "border-base-300 focus-within:border-primary focus-within:ring-primary/25"}`}>
				<div aria-hidden className={`${box} text-transparent`} style={{ minHeight: `${minRows * 1.625 + 1.25}em` }}>
					{value.split(BLANK).map((part, i) =>
						/^\{[a-z_]+\}$/.test(part) ? (
							<mark key={i} className={`rounded text-transparent ${wrong.includes(part.slice(1, -1)) ? "bg-error/20" : "bg-warning/35"}`}>
								{part}
							</mark>
						) : (
							part
						),
					)}
					{"\n"}
				</div>
				<textarea
					ref={ref}
					id={id}
					value={value}
					onChange={(e) => onChange(e.target.value)}
					className={`${box} absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent outline-none`}
				/>
			</div>
			{wrong.length > 0 && (
				<p className="mt-1.5 text-[12.5px] leading-snug text-error-content">
					{wrong.map((w) => `“${w}”`).join(", ")} isn’t a blank this message has. Remove it, or pick one below.
				</p>
			)}
			{blanks.length > 0 && (
				<div className="mt-2 flex flex-wrap gap-1.5">
					{blanks.map((b) => (
						<button key={b} type="button" onClick={() => insert(b)} className="press inline-flex h-[30px] items-center gap-1 rounded-full border border-dashed border-base-300 px-2.5 text-[12.5px]">
							<Plus size={12} className="text-muted" aria-hidden />
							{blankLabel(b)}
						</button>
					))}
				</div>
			)}
		</>
	);
};

export const Label = ({ htmlFor, hint, children }) => (
	<label htmlFor={htmlFor} className="mb-1.5 mt-3.5 flex items-baseline justify-between text-[13px] font-medium first:mt-0">
		{children}
		{hint && <small className="text-xs font-normal text-muted">{hint}</small>}
	</label>
);

// tone "page": on the grey page itself, so a shade darker than the sheet's preview.
export const Preview = ({ tone, children }) => (
	<div className={`whitespace-pre-wrap rounded-[10px] px-3 py-2.5 text-[13.5px] leading-normal ${tone === "page" ? "bg-base-300/60" : "bg-base-200"}`}>
		{children}
	</div>
);

// How the message looks in the Telegram group, button included.
export const TelegramPreview = ({ bot, text, button, time }) => (
	<div className="flex items-end gap-2 rounded-[10px] bg-[oklch(94%_0.03_160)] p-2.5">
		<BotFace bot={bot} />
		<div className="min-w-0 max-w-[270px]">
			<div className="whitespace-pre-wrap break-words rounded-xl rounded-bl-sm bg-white px-2.5 pb-1.5 pt-[7px] text-[13px] leading-[1.45] shadow-[0_1px_1px_oklch(0%_0_0/.08)]">
				<div className="mb-0.5 text-[12.5px] font-semibold text-[oklch(55%_0.13_60)]">{BOT_NAMES[bot]}</div>
				{/* split keeps the bold lines at the odd places */}
				{text.split(BOLD_LINE).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}
				<div className="mt-0.5 text-right text-[11px] text-muted">{time}</div>
			</div>
			{button && (
				<div className="mt-1 rounded-lg bg-[oklch(42%_0.05_160/.8)] py-[7px] text-center text-[13px] font-semibold text-white">{button}</div>
			)}
		</div>
	</div>
);
