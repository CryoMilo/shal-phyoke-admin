const TONES = {
	warning: "bg-[#fbe9d6] text-[#8a4a14]",
	success: "bg-[#e6f1e4] text-success",
	neutral: "bg-base-200 text-muted",
	error: "bg-[#f8e3dc] text-base-content",
};

export const Badge = ({ tone = "neutral", className = "", children }) => (
	<span className={`badge badge-sm border-0 font-semibold rounded-selector ${TONES[tone] ?? TONES.neutral} ${className}`}>
		{children}
	</span>
);
