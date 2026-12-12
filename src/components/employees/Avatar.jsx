import { colorFor, initials } from "./employeeLogic";

const SIZES = { xs: "size-6 text-[10px]", sm: "size-9 text-xs", md: "size-11 text-sm", lg: "size-24 text-3xl" };

// The person's photo (a signed URL) or their initials on their colour. ring: the birthday ring.
export const Avatar = ({ person, url, size = "md", ring = false, className = "" }) => (
	<span
		className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-white ${SIZES[size]} ${
			ring ? "ring-2 ring-offset-2 ring-offset-base-100 ring-[#c2185b]" : ""
		} ${className}`}
		style={{ background: colorFor(person?.id) }}>
		{url ? <img src={url} alt="" className="size-full object-cover" /> : initials(person?.name)}
	</span>
);
