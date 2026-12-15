import { shortNo } from "../../../utils/combineRules";

// The success toast in the app's own style, with Undo for as long as it shows.
export const CombinedToast = ({ source, target, count, onUndo, closeToast }) => (
	<div className="flex items-center gap-3">
		<div className="min-w-0 flex-1">
			<p className="font-semibold">Combined into {shortNo(target)}</p>
			<p className="text-[13px] opacity-75">
				{count} {count === 1 ? "item" : "items"} moved from {shortNo(source)}
			</p>
		</div>
		<button
			type="button"
			className="press -my-2 min-h-11 shrink-0 rounded-lg px-3 text-[15px] font-semibold text-primary"
			onClick={() => {
				closeToast?.();
				onUndo();
			}}>
			Undo
		</button>
	</div>
);

