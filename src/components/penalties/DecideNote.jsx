import { TriangleAlert } from "lucide-react";
import { nthText } from "./lateLogic";

// The 6th time over 45 minutes. The app only says so; it never fires anyone or closes a login.
export const DecideNote = ({ name, nth, onClick }) => {
	const body = (
		<>
			<TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
			<span>
				<b>
					{name} was late over 45 minutes for the {nthText(nth)} time.
				</b>{" "}
				You decide what happens next.
			</span>
		</>
	);
	const look = "mb-3 flex w-full gap-2.5 rounded-box bg-error/15 px-4 py-3 text-left text-sm text-error-content";
	return onClick ? (
		<button type="button" onClick={onClick} className={`press outline-none focus-visible:ring-2 focus-visible:ring-primary ${look}`}>
			{body}
		</button>
	) : (
		<p className={look}>{body}</p>
	);
};
