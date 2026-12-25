import { MessengerTag } from "../ui/MessengerTag";
import { initials } from "../requests/requestLogic";
import { lastOrderLabel } from "./customerFilters";

export const Avatar = ({ name, className = "size-[38px] text-[12.5px] bg-base-300" }) => (
	<span aria-hidden className={`grid flex-none place-items-center rounded-full font-bold text-base-content/80 ${className}`}>
		{initials(name)}
	</span>
);

export const NameTag = ({ c, className = "text-[15px] font-semibold leading-tight" }) => (
	<span className={`flex min-w-0 items-center gap-1.5 ${className}`}>
		<span className="truncate">{c.name}</span>
		{c.messenger_psid && <MessengerTag />}
	</span>
);

export const Mark = ({ on, children }) => (on ? <mark className="rounded-[3px] bg-primary/45 px-0.5 text-inherit">{children}</mark> : children);

// One customer: who and where on the left, how often they order on the right. same: the parts to mark (sameParts).
export const CustomerLine = ({ c, same = {}, note, className = "px-3 py-[11px]", ...button }) => {
	const Tag = button.onClick ? "button" : "div";
	const where = c.delivery_address || c.building_info;
	return (
		<Tag {...(button.onClick ? { type: "button" } : {})} {...button} className={`flex w-full items-center gap-[11px] text-left ${button.onClick ? "press disabled:opacity-50" : ""} ${className}`}>
			<Avatar name={c.name} />
			<span className="min-w-0 flex-1">
				<NameTag c={c} />
				<span className="block truncate text-[12.5px] text-base-content/65">
					{note ?? (
						<>
							{where && <Mark on={same.place}>{where}</Mark>}
							{where && c.phone && " · "}
							{c.phone && <Mark on={same.phone}>{c.phone}</Mark>}
						</>
					)}
				</span>
			</span>
			<span className="flex-none text-right text-sm font-semibold leading-snug tabular-nums">
				{c.total_orders ?? 0} order{c.total_orders === 1 ? "" : "s"}
				<span className="block text-[12.5px] font-normal text-base-content/65">{lastOrderLabel(c.last_order_at)}</span>
			</span>
		</Tag>
	);
};
