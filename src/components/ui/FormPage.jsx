import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { Sheet } from "./Sheet";
import { useMediaQuery, WIDE } from "../../hooks/useMediaQuery";

// A form: the side sheet on wider screens, its own page on phones (back arrow, the main button pinned at the bottom).
export const FormPage = ({ open, onOpenChange, title, description, footer, children }) => {
	const wide = useMediaQuery(WIDE);
	useEffect(() => {
		if (wide || !open) return;
		const close = (e) => e.key === "Escape" && onOpenChange(false);
		window.addEventListener("keydown", close);
		return () => window.removeEventListener("keydown", close);
	}, [wide, open, onOpenChange]);

	if (wide) return <Sheet {...{ open, onOpenChange, title, description, footer }}>{children}</Sheet>;
	if (!open) return null;
	return createPortal(
		<div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[1000] flex flex-col bg-base-100">
			<div className="flex items-center gap-2 border-b border-base-300 px-2 pt-[env(safe-area-inset-top)] h-[calc(56px+env(safe-area-inset-top))]">
				<button type="button" aria-label="Back" className="btn btn-ghost btn-sm btn-square" onClick={() => onOpenChange(false)}>
					<ChevronLeft className="size-6" aria-hidden />
				</button>
				<h2 className="text-[17px] font-semibold truncate">{title}</h2>
			</div>
			<div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4">
				{description && <p className="mb-4 text-[13px] text-muted">{description}</p>}
				{children}
			</div>
			{footer && (
				<div className="flex gap-2 border-t border-base-300 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] [&>*]:flex-1">{footer}</div>
			)}
		</div>,
		document.body
	);
};
