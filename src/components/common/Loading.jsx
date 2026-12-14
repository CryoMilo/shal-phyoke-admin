export const Loading = ({ message = "Loading..." }) => {
	return (
		<div className="min-h-screen bg-base-200 flex items-center justify-center">
			<div className="text-center">
				<span className="loading loading-spinner loading-md text-base-content/40"></span>
				<p className="mt-3 text-sm text-muted">{message}</p>
			</div>
		</div>
	);
};
