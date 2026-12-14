import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Drawer } from "vaul";
import { useMediaQuery, WIDE } from "../../hooks/useMediaQuery";

const titleClass = "text-[15px] font-semibold";
const glass = "bg-base-100/95 backdrop-blur-xl shadow-overlay";

// Apple-style header: Cancel on the left, the title, Done on the right (when the picker needs one).
const Header = ({ titleNode, onClose, onDone }) => (
	<div className="grid h-12 grid-cols-[1fr_auto_1fr] items-center border-b border-base-300/70 px-4">
		<button type="button" className="justify-self-start text-[15px] text-muted press" onClick={onClose}>
			Cancel
		</button>
		{titleNode}
		{onDone ? (
			<button type="button" className="justify-self-end text-[15px] font-semibold press" onClick={onDone}>
				Done
			</button>
		) : (
			<span />
		)}
	</div>
);

/**
 * The date and time pickers' pop-up. Phones: a bottom sheet (its own vaul drawer, so it can stack on any
 * sheet or form page). Wider screens: a popover under the field (anchorRef), like the Mac's.
 * It sits above sheets and form pages (z 1100).
 */
export const PickerSheet = ({ open, onClose, onDone, title, anchorRef, footer, children }) => {
	const wide = useMediaQuery(WIDE);
	if (!wide)
		return (
			<Drawer.Root open={open} onOpenChange={(o) => !o && onClose()} repositionInputs={false}>
				<Drawer.Portal>
					<Drawer.Overlay className="fixed inset-0 z-[1100] bg-black/20" />
					<Drawer.Content aria-describedby={undefined} className={`fixed inset-x-0 bottom-0 z-[1100] rounded-t-[20px] outline-none ${glass}`}>
						<Header titleNode={<Drawer.Title className={titleClass}>{title}</Drawer.Title>} onClose={onClose} onDone={onDone} />
						<div className="px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))]">
							{children}
							{footer && <div className="mt-2 flex justify-center">{footer}</div>}
						</div>
					</Drawer.Content>
				</Drawer.Portal>
			</Drawer.Root>
		);
	return open ? <Popover {...{ onClose, onDone, title, anchorRef, footer, children }} /> : null;
};

const Popover = ({ onClose, onDone, title, anchorRef, footer, children }) => {
	const id = useId();
	const ref = useRef(null);
	const [pos, setPos] = useState(null);
	const closeRef = useRef(onClose);
	useEffect(() => {
		closeRef.current = onClose;
	});

	// Under the field, or above it when there's no room; kept inside the window.
	useLayoutEffect(() => {
		const a = anchorRef?.current?.getBoundingClientRect();
		const h = ref.current?.offsetHeight ?? 360;
		const w = 320;
		if (!a) return setPos({ top: Math.max(8, (window.innerHeight - h) / 2), left: Math.max(8, (window.innerWidth - w) / 2) });
		const below = a.bottom + 6 + h <= window.innerHeight - 8;
		setPos({
			top: below ? a.bottom + 6 : Math.max(8, a.top - h - 6),
			left: Math.min(Math.max(8, a.left), window.innerWidth - w - 8),
		});
	}, [anchorRef]);

	// Escape closes only the picker, not the sheet or form page under it.
	useEffect(() => {
		const onKey = (e) => {
			if (e.key !== "Escape") return;
			e.stopPropagation();
			closeRef.current();
		};
		document.addEventListener("keydown", onKey, true);
		ref.current?.focus();
		return () => document.removeEventListener("keydown", onKey, true);
	}, []);

	return createPortal(
		<div className="fixed inset-0 z-[1100]">
			<div className="absolute inset-0" onClick={onClose} />
			<div
				ref={ref}
				role="dialog"
				aria-modal="true"
				aria-labelledby={id}
				tabIndex={-1}
				style={pos ?? { visibility: "hidden" }}
				className={`absolute w-[320px] overflow-hidden rounded-2xl border border-base-300/60 outline-none animate-fade-in ${glass}`}>
				<Header
					titleNode={
						<h2 id={id} className={titleClass}>
							{title}
						</h2>
					}
					onClose={onClose}
					onDone={onDone}
				/>
				<div className="p-3">
					{children}
					{footer && <div className="mt-2 flex justify-center">{footer}</div>}
				</div>
			</div>
		</div>,
		document.body
	);
};

const ROW = 40;

/**
 * One scroll wheel, like the iPhone's: rows snap to the band in the middle.
 * items: [{ value, label }]. Tapping a row or the arrow keys pick too.
 */
export const Wheel = ({ items, value, onChange, label, className = "" }) => {
	const ref = useRef(null);
	const timer = useRef(null);
	const index = Math.max(0, items.findIndex((i) => i.value === value));

	useLayoutEffect(() => {
		const el = ref.current;
		if (el && Math.round(el.scrollTop / ROW) !== index) el.scrollTo?.({ top: index * ROW, behavior: el.dataset.ready ? "smooth" : "instant" });
		if (el) el.dataset.ready = "1";
	}, [index]);
	useEffect(() => () => clearTimeout(timer.current), []);

	// When the scrolling settles, the row in the band is the value.
	const onScroll = () => {
		clearTimeout(timer.current);
		timer.current = setTimeout(() => {
			const el = ref.current;
			if (!el) return;
			const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)));
			if (items[i].value !== value) onChange(items[i].value);
		}, 90);
	};
	const onKeyDown = (e) => {
		const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
		if (!step) return;
		e.preventDefault();
		const next = items[index + step];
		if (next) onChange(next.value);
	};

	const fade = "linear-gradient(transparent, #000 38%, #000 62%, transparent)";
	return (
		<div
			ref={ref}
			role="listbox"
			aria-label={label}
			tabIndex={0}
			onScroll={onScroll}
			onKeyDown={onKeyDown}
			style={{ height: ROW * 5, maskImage: fade, WebkitMaskImage: fade }}
			className={`relative snap-y snap-mandatory overflow-y-auto overscroll-contain outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}>
			<div style={{ height: ROW * 2 }} />
			{items.map((it, i) => (
				<div
					key={it.value}
					role="option"
					aria-selected={i === index}
					onClick={() => onChange(it.value)}
					style={{ height: ROW }}
					className={`flex snap-center cursor-pointer items-center justify-center text-[20px] tabular-nums transition-colors ${
						i === index ? "font-semibold text-base-content" : "text-base-content/45"
					}`}>
					{it.label}
				</div>
			))}
			<div style={{ height: ROW * 2 }} />
		</div>
	);
};

// Wheels side by side over the shared band.
export const Wheels = ({ children }) => (
	<div className="relative flex gap-1">
		<div className="pointer-events-none absolute inset-x-0 rounded-lg bg-base-200" style={{ top: ROW * 2, height: ROW }} aria-hidden />
		{children}
	</div>
);
