// The mockup's own icon set: one stroke, one weight.
const P = {
	x: <path d="M6 6l12 12M18 6L6 18" />,
	plus: <path d="M12 5v14M5 12h14" />,
	minus: <path d="M5 12h14" />,
	right: <path d="M9 6l6 6-6 6" />,
	down: <path d="M6 9l6 6 6-6" />,
	edit: <path d="M4 20h4L19 9l-4-4L4 16z" />,
	left: <path d="M15 6l-6 6 6 6" />,
	pen: <path d="M4 20h4L19 9l-4-4L4 16z" />,
	pin: (
		<>
			<path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" />
			<circle cx="12" cy="9" r="2.5" />
		</>
	),
	home: (
		<>
			<path d="M4 11l8-7 8 7v9H4z" />
			<path d="M10 20v-6h4v6" />
		</>
	),
	up: (
		<>
			<path d="M12 16V4M7 9l5-5 5 5" />
			<path d="M4 16v4h16v-4" />
		</>
	),
	chat: <path d="M4 5h16v11H9l-5 4z" />,
	check: <path d="M5 12l5 5 9-10" />,
	alert: (
		<>
			<circle cx="12" cy="12" r="9" />
			<path d="M12 7v6M12 16.5v.5" />
		</>
	),
	moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
	bag: (
		<>
			<path d="M5 8h14l-1 12H6z" />
			<path d="M9 8V6a3 3 0 0 1 6 0v2" />
		</>
	),
	hour: <path d="M5 22h14M5 2h14M17 22v-4.2a2 2 0 0 0-.6-1.4L12 12l-4.4 4.4a2 2 0 0 0-.6 1.4V22M7 2v4.2a2 2 0 0 0 .6 1.4L12 12l4.4-4.4a2 2 0 0 0 .6-1.4V2" />,
	clock: (
		<>
			<circle cx="12" cy="12" r="9" />
			<path d="M12 7v5l3 2" />
		</>
	),
	globe: (
		<>
			<circle cx="12" cy="12" r="9" />
			<path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z" />
		</>
	),
	ticket: (
		<>
			<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 0 0-4V6H3z" />
			<path d="M14 6v12" strokeDasharray="2 2.5" />
		</>
	),
	store: (
		<>
			<path d="M4 10v10h16V10" />
			<path d="M3 10l2-6h14l2 6c0 1.5-1.3 2.5-3 2.5S15 11.5 15 10c0 1.5-1.3 2.5-3 2.5S9 11.5 9 10c0 1.5-1.3 2.5-3 2.5S3 11.5 3 10z" />
		</>
	),
	copy: (
		<>
			<path d="M9 9h11v11H9z" />
			<path d="M5 15H4V4h11v1" />
		</>
	),
	building: (
		<>
			<path d="M5 21V4h10v17M15 9h4v12M3 21h18" />
			<path d="M8 8h1M11 8h1M8 12h1M11 12h1M8 16h1M11 16h1" />
		</>
	),
};
export const Icon = ({ name, className = "i", style }) => (
	<svg className={className} style={style} viewBox="0 0 24 24" aria-hidden="true">
		{P[name]}
	</svg>
);
