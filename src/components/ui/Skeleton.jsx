const WIDTHS = ["w-[70%]", "w-[45%]", "w-[85%]", "w-[60%]"];

export const Skeleton = ({ lines = 3, className = "" }) => (
	<div aria-busy="true" className={className}>
		{Array.from({ length: lines }, (_, i) => (
			<div key={i} className={`skeleton h-3.5 rounded-full my-2.5 ${WIDTHS[i % WIDTHS.length]}`} />
		))}
	</div>
);

// Shaped like ListRow, so the list doesn't jump when the data arrives.
export const SkeletonRows = ({ count = 4, className = "" }) => (
	<div aria-busy="true" className={className}>
		{Array.from({ length: count }, (_, i) => (
			<div key={i} data-skeleton-row className="flex items-center justify-between min-h-14 py-3 border-b border-base-200 last:border-0">
				<div className="flex-1">
					<div className="skeleton h-3.5 w-1/2 rounded-full" />
					<div className="skeleton h-3 w-1/3 rounded-full mt-2" />
				</div>
				<div className="skeleton h-3.5 w-14 rounded-full" />
			</div>
		))}
	</div>
);
