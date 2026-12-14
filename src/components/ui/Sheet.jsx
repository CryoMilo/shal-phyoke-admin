import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Drawer } from "vaul";
import { useMediaQuery, WIDE } from "../../hooks/useMediaQuery";

const bodyClass = "flex-1 min-h-0 overflow-y-auto overscroll-contain px-5";
const footerClass = "flex gap-2 px-5 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] [&>*]:flex-1";

// One pop-up look: a bottom sheet on phones, a centred panel on wide screens. Never open one on top of another.
// iOS keeps fixed elements on the layout viewport when the keyboard opens, so vaul's own fix
// (repositionInputs) misplaces the sheet. Pin it to the top of the keyboard and fit the visible height.
const useKeyboardFit = (ref, active) => {
	useEffect(() => {
		const vv = window.visualViewport;
		if (!active || !vv) return;
		const fit = () => {
			const el = ref.current;
			if (!el) return;
			const keyboard = Math.round(window.innerHeight - vv.height - vv.offsetTop);
			// Under ~80px is browser chrome moving, not a keyboard.
			if (keyboard > 80) {
				el.style.bottom = `${keyboard}px`;
				el.style.maxHeight = `${Math.round(vv.height - 12)}px`;
				const focused = document.activeElement;
				if (el.contains(focused)) focused.scrollIntoView?.({ block: "nearest" });
			} else {
				el.style.bottom = "";
				el.style.maxHeight = "";
			}
		};
		vv.addEventListener("resize", fit);
		vv.addEventListener("scroll", fit);
		return () => {
			vv.removeEventListener("resize", fit);
			vv.removeEventListener("scroll", fit);
		};
	}, [ref, active]);
};

// action: a small control pinned to the header's right (it never scrolls with the body).
export const Sheet = ({ open, onOpenChange, title, description, footer, action, children }) => {
	const wide = useMediaQuery(WIDE);
	const drawerRef = useRef(null);
	useKeyboardFit(drawerRef, open && !wide);
	if (wide) return <Panel {...{ open, onOpenChange, title, description, footer, action, children }} />;
	return (
		<Drawer.Root open={open} onOpenChange={onOpenChange} repositionInputs={false}>
			<Drawer.Portal>
				{/* z-[1000]: above the old DaisyUI modals (z-index 999) a sheet can open from. */}
				<Drawer.Overlay className="fixed inset-0 z-[1000] bg-black/30" />
				<Drawer.Content
					ref={drawerRef}
					{...(description ? {} : { "aria-describedby": undefined })}
					className="fixed inset-x-0 bottom-0 z-[1000] flex max-h-[90dvh] flex-col rounded-t-2xl bg-base-100 shadow-overlay outline-none">
					<Drawer.Handle className="!mt-2 !mb-3 !h-[5px] !w-9 !bg-base-300" />
					<div className="relative px-5 pb-3 text-center">
					{action && <div className="absolute right-4 top-0">{action}</div>}
						<Drawer.Title className="text-[17px] font-semibold">{title}</Drawer.Title>
						{description && (
							<Drawer.Description className="text-[13px] text-muted mt-0.5">{description}</Drawer.Description>
						)}
					</div>
					<div data-sheet-body className={`${bodyClass} ${footer ? "" : "pb-[calc(16px+env(safe-area-inset-bottom))]"}`}>
						{children}
					</div>
					{footer && (
						<div data-sheet-footer className={footerClass}>
							{footer}
						</div>
					)}
				</Drawer.Content>
			</Drawer.Portal>
		</Drawer.Root>
	);
};

const Panel = ({ open, onOpenChange, title, description, footer, action, children }) => {
	const id = useId();
	const ref = useRef(null);
	// Latest callback without re-running the effect: a re-run would pull focus out of a field being typed in.
	const changeRef = useRef(onOpenChange);
	useEffect(() => {
		changeRef.current = onOpenChange;
	});

	useEffect(() => {
		if (!open) return;
		const onKey = (e) => e.key === "Escape" && changeRef.current(false);
		document.addEventListener("keydown", onKey);
		const overflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		ref.current?.focus();
		return () => {
			document.removeEventListener("keydown", onKey);
			document.body.style.overflow = overflow;
		};
	}, [open]);

	if (!open) return null;
	return createPortal(
		<div className="fixed inset-0 z-[1000] flex items-center justify-center p-6">
			<div className="absolute inset-0 bg-black/30 animate-fade-in" onClick={() => onOpenChange(false)} />
			<div
				ref={ref}
				role="dialog"
				aria-modal="true"
				aria-labelledby={`${id}-title`}
				tabIndex={-1}
				className="relative flex max-h-[85dvh] w-full max-w-[480px] flex-col rounded-box bg-base-100 pt-5 shadow-overlay outline-none animate-fade-in">
				<div className="relative px-5 pb-3 text-center">
					{action && <div className="absolute right-4 top-0">{action}</div>}
					<h2 id={`${id}-title`} className="text-[17px] font-semibold">
						{title}
					</h2>
					{description && <p className="text-[13px] text-muted mt-0.5">{description}</p>}
				</div>
				<div data-sheet-body className={bodyClass}>
					{children}
				</div>
				{footer ? (
					<div data-sheet-footer className={footerClass}>
						{footer}
					</div>
				) : (
					<div className="h-5" />
				)}
			</div>
		</div>,
		document.body,
	);
};
