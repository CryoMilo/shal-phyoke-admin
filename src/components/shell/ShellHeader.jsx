import { useContext, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { ShellHeaderContext } from "./useShellHeader";

export const ShellHeaderProvider = ({ children }) => {
	const [header, setHeader] = useState(null);
	return <ShellHeaderContext.Provider value={{ header, setHeader }}>{children}</ShellHeaderContext.Provider>;
};

export const ShellTitle = ({ fallback }) => {
	const { header } = useContext(ShellHeaderContext);
	if (!header) return <p className="text-[17px] font-semibold truncate">{fallback}</p>;
	return (
		<div className="flex min-w-0 items-center gap-1">
			<Link to={header.backTo} className="press -ml-2 flex shrink-0 items-center rounded-field py-2 pl-1 pr-2 text-[15px] text-muted outline-none focus-visible:ring-2 focus-visible:ring-primary">
				<ChevronLeft className="size-5" aria-hidden />
				<span className={header.iconOnly ? "sr-only" : ""}>{header.backLabel}</span>
			</Link>
			<p className="truncate text-[17px] font-semibold">{header.title}</p>
		</div>
	);
};
