// Just the spinner: no background of its own, so it sits on whatever is behind it.
export const Loading = () => (
	<div role="status" aria-label="Loading" className="flex w-full justify-center py-16">
		<span className="loading loading-spinner loading-lg text-base-content/40" aria-hidden />
	</div>
);
