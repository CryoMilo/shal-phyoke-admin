const TONES = {
	warning: "bg-warning/25 text-warning-content",
	success: "bg-success/20 text-success-content",
	neutral: "bg-base-200 text-muted",
	error: "bg-error/15 text-error-content",
};

export const Badge = ({ tone = "neutral", className = "", children }) => (
	<span className={`badge badge-sm border-0 font-semibold rounded-selector ${TONES[tone] ?? TONES.neutral} ${className}`}>
		{children}
	</span>
);
