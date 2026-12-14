import { useId } from "react";

// A red rubber "paid" stamp with the method (CASH / QR) in the middle, shown beside a paid total.
const TEETH = 36;
const EDGE = Array.from({ length: TEETH * 2 }, (_, i) => {
	const r = i % 2 ? 45 : 49;
	const a = (Math.PI * i) / TEETH;
	return `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`;
}).join(" ");

const LABEL = { cash: "CASH", qr: "QR" };

export const PaidStamp = ({ method, size = 64, className = "" }) => {
	const word = LABEL[method] ?? "PAID";
	const id = useId();
	return (
		<svg
			role="img"
			aria-label={`Paid with ${method === "qr" ? "QR" : method === "cash" ? "Cash" : "unknown"}`}
			viewBox="0 0 100 100"
			width={size}
			height={size}
			className={`flex-none -rotate-12 text-red-600 opacity-75 ${className}`}>
			<defs>
				<path id={`${id}t`} d="M 17 50 A 33 33 0 0 1 83 50" />
				<path id={`${id}b`} d="M 13 50 A 37 37 0 0 0 87 50" />
			</defs>
			<g fill="none" stroke="currentColor">
				<polygon points={EDGE} strokeWidth="2.5" />
				<circle cx="50" cy="50" r="40" strokeWidth="2" />
				<circle cx="50" cy="50" r="27" strokeWidth="1.5" />
			</g>
			<g fill="currentColor" fontFamily="Arial, sans-serif" fontWeight="800">
				<text fontSize="9" letterSpacing="1.5" textAnchor="middle">
					<textPath href={`#${id}t`} startOffset="50%">
						THANK YOU
					</textPath>
				</text>
				<text fontSize="9" letterSpacing="1.5" textAnchor="middle">
					<textPath href={`#${id}b`} startOffset="50%">
						THANK YOU
					</textPath>
				</text>
				<text x="50" y="57" fontSize={word.length > 2 ? 18 : 22} textAnchor="middle">
					{word}
				</text>
			</g>
		</svg>
	);
};
