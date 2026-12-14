import { Fragment } from "react";
import { Link } from "@tanstack/react-router";
import { useMediaQuery, DESKTOP } from "../../hooks/useMediaQuery";

// Computers: "Menu / Mohinga / Quick notes" at the top, every part but the last a link, actions on the right.
// Phones use the top bar's back link instead (useShellHeader).
const MenuTrail = ({ parts, actions }) => {
	const desktop = useMediaQuery(DESKTOP);
	if (!desktop) return null;
	return (
		<div className="mb-4 flex items-center gap-3">
			<nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-2 text-[17px]">
				{parts.map((p, i) => (
					<Fragment key={i}>
						{i > 0 && <span className="text-muted">/</span>}
						{p.to ? (
							<Link to={p.to} params={p.params} className="shrink-0 text-muted hover:text-base-content">
								{p.label}
							</Link>
						) : (
							<span className="truncate font-semibold">{p.label}</span>
						)}
					</Fragment>
				))}
			</nav>
			{actions && <div className="flex shrink-0 gap-2">{actions}</div>}
		</div>
	);
};

export default MenuTrail;
