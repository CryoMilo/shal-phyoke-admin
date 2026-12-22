// The Messenger mark: this customer or request came through Pillow and the order app.
export const MessengerTag = ({ size = 16, className = "" }) => (
	<span
		title="From the order app"
		aria-label="From the order app"
		className={`inline-grid shrink-0 place-items-center rounded-[5px] bg-[#0a7cff] text-white ${className}`}
		style={{ width: size, height: size }}>
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden style={{ width: size * 0.62, height: size * 0.62 }}>
			<path d="M12 2C6.5 2 2 6.1 2 11.2c0 2.9 1.4 5.5 3.7 7.2V22l3.4-1.9c.9.3 1.9.4 2.9.4 5.5 0 10-4.1 10-9.2S17.5 2 12 2zm1 12.4-2.5-2.7-4.9 2.7 5.4-5.7 2.6 2.7 4.8-2.7-5.4 5.7z" />
		</svg>
	</span>
);
