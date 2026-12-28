import { Chip } from "./parts";

// extra: more choices, before the vendors.
export const VendorFilter = ({ vendors, value, onChange, extra = [] }) => (
	<div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
		{[{ id: "all", name: "All" }, ...extra, ...vendors].map((v) => (
			<Chip key={v.id} on={value === v.id} onClick={() => onChange(v.id)} className="!h-11 flex-none whitespace-nowrap px-4 !text-[15px]">
				{v.name}
			</Chip>
		))}
	</div>
);
