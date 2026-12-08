import { FolderOpen } from "lucide-react";
import useOrderStore from "../../../stores/orderStore";

// Drafts with its count: a bordered square over the menu, or a plain icon in the phone's top bar.
const DraftsButton = ({ onClick, plain = false }) => {
	const count = useOrderStore((s) => s.drafts.length);
	return (
		<button
			type="button"
			aria-label="Drafts"
			onClick={onClick}
			className={`press relative flex size-12 flex-none items-center justify-center rounded-field ${
				plain ? "" : "border border-base-300 bg-base-100"
			}`}>
			<FolderOpen className="size-5" aria-hidden />
			{count > 0 && (
				<span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-secondary px-1 text-center text-xs font-semibold leading-5 text-secondary-content">
					{count}
				</span>
			)}
		</button>
	);
};

export default DraftsButton;
