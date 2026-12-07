const TONES = {
	warning: "bg-[#fff7d6] text-[#7a5a00]",
	success: "bg-[#e9f8ee] text-success",
	neutral: "bg-base-200 text-muted",
	error: "bg-[#fff0ef] text-[#c4291c]",
};

export const Badge = ({ tone = "neutral", className = "", children }) => (
	<span className={`badge badge-sm border-0 font-semibold rounded-md ${TONES[tone] ?? TONES.neutral} ${className}`}>
		{children}
	</span>
);
