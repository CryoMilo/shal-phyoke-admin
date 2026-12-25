import { useId } from "react";
import { ChevronRight } from "lucide-react";
import { Avatar } from "../employees/Avatar";

// The grouped lists of the Check-ins tab.
export const Group = ({ title, items, render, count = true }) => {
	const id = useId();
	if (!items.length) return null;
	return (
		<section aria-labelledby={id} className="mb-3">
			<h3 id={id} className="mx-1 mb-1.5 text-[13.5px] font-semibold text-muted">
				{title}
				{count && ` · ${items.length}`}
			</h3>
			<div className="overflow-hidden rounded-box bg-base-100 shadow-card">{items.map(render)}</div>
		</section>
	);
};

const thumb = "size-10 shrink-0 overflow-hidden rounded-[9px] bg-base-300";
const Thumb = ({ src }) => src && <img src={src} alt="" className="size-full object-cover" />;

// chevron: only for rows that open something still to do. action: a control of its own at the end.
// photo: { url, onOpen } shows a check-in photo in place of the avatar; onOpen makes it a button of its own.
export const PersonRow = ({ person, url, sub, end, onClick, chevron = true, action, photo }) => {
	const body = (
		<>
			{!photo ? (
				<Avatar person={person} url={url} size="sm" />
			) : (
				!photo.onOpen && (
					<span className={thumb}>
						<Thumb src={photo.url} />
					</span>
				)
			)}
			<span className="min-w-0 flex-1">
				<span className="block text-[15px] font-semibold">{person.name}</span>
				{sub && <span className="block text-[13px] tabular-nums text-muted">{sub}</span>}
			</span>
			{end}
			{onClick && chevron && <ChevronRight size={18} className="shrink-0 text-base-content/30" aria-hidden />}
		</>
	);
	const inner = `flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2 pr-4 text-left ${photo?.onOpen ? "pl-3" : "pl-4"}`;
	return (
		<div className="flex items-center border-t border-base-200 first:border-0">
			{photo?.onOpen && (
				<button type="button" aria-label={`Photo of ${person.name}`} onClick={photo.onOpen} className={`press relative ml-4 outline-none focus-visible:ring-2 focus-visible:ring-primary ${thumb}`}>
					<Thumb src={photo.url} />
				</button>
			)}
			{onClick ? (
				<button type="button" onClick={onClick} className={`press outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${inner}`}>
					{body}
				</button>
			) : (
				<div className={inner}>{body}</div>
			)}
			{action && <div className="pr-4">{action}</div>}
		</div>
	);
};
