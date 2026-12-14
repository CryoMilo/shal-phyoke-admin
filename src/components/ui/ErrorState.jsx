import { Button } from "./Button";

// Shown in place of a list or page whose data failed to load. No toast.
export const ErrorState = ({ title, message = "Check the connection and try again.", onRetry, className = "" }) => (
	<div role="alert" className={`text-center px-2 py-5 ${className}`}>
		<p className="font-semibold text-[15px]">{title}</p>
		<p className="text-sm text-muted mt-1.5 mb-3">{message}</p>
		{onRetry && (
			<Button variant="secondary" size="sm" onClick={() => onRetry()}>
				Try again
			</Button>
		)}
	</div>
);
