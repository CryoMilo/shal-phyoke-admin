import { ChevronRight } from "lucide-react";

export const ListRow = ({ title, subtitle, value, badge, onClick, className = "" }) => {
	const Tag = onClick ? "button" : "div";
	return (
		<Tag
			{...(onClick ? { type: "button", onClick } : {})}
			className={`flex w-full items-center justify-between gap-3 min-h-14 py-3 text-left border-b border-base-200 last:border-0 ${
				onClick ? "press" : ""
			} ${className}`}>
			<div className="min-w-0">
				<div className="text-[15px] truncate">{title}</div>
				{subtitle && <div className="text-xs text-muted truncate">{subtitle}</div>}
			</div>
			<div className="flex items-center gap-2 shrink-0">
				{(value != null || badge) && (
					<div className="text-right">
						{value != null && <div className="text-[15px] font-semibold tabular-nums">{value}</div>}
						{badge}
					</div>
				)}
				{onClick && <ChevronRight size={18} className="text-muted" aria-hidden />}
			</div>
		</Tag>
	);
};
