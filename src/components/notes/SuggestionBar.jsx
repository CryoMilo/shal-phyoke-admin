import { typedPiece } from "../../utils/noteSuggest";

// Three equal buttons in one strip, like the iPhone keyboard's suggestions. Tapping one never takes
// focus from the field (mousedown is prevented), so typing carries on.
const Highlight = ({ text, typed }) => {
	const i = typed ? text.toLowerCase().indexOf(typed.toLowerCase()) : -1;
	if (i < 0) return text;
	return (
		<>
			{text.slice(0, i)}
			<b>{text.slice(i, i + typed.length)}</b>
			{text.slice(i + typed.length)}
		</>
	);
};

export const SuggestionBar = ({ suggestions, value, onPick, className = "" }) => {
	const typed = typedPiece(value);
	return (
		<div role="group" aria-label="Suggestions" className={`flex h-10 overflow-hidden rounded-field bg-base-200 text-sm ${className}`}>
			{suggestions.length === 0 ? (
				<span className="flex flex-1 items-center justify-center text-muted">No suggestions</span>
			) : (
				suggestions.map((s) => (
					<button
						key={s}
						type="button"
						onMouseDown={(e) => e.preventDefault()}
						onClick={() => onPick(s)}
						className="press min-w-0 flex-1 truncate border-r border-base-300 px-2 last:border-0 hover:bg-base-300/50">
						<Highlight text={s} typed={typed} />
					</button>
				))
			)}
		</div>
	);
};
