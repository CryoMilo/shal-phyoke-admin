import { ChevronRight } from "lucide-react";
import { listRow } from "./parts";

// strong: the right side is the thing to do now, drawn as a button.
export const TapRow = ({ title, sub, right, onClick, strong }) => (
	<li className={listRow}>
		<button type="button" onClick={onClick} className="press flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
			<span className="min-w-0 flex-1">
				<b className="block text-base font-semibold leading-[1.7]">{title}</b>
				<span className="block text-sm text-muted">{sub}</span>
			</span>
			{right && <span className={`flex-none text-[15px] ${strong ? "rounded-field bg-primary px-3 py-2 font-semibold text-primary-content" : "text-muted"}`}>{right}</span>}
			{!strong && <ChevronRight className="size-5 flex-none text-muted" aria-hidden />}
		</button>
	</li>
);
