import { renderSVG } from "uqr";
import { useCheckInSetup } from "../queries/checkIns";
import { ErrorState } from "../components/ui/ErrorState";

// The staff check-in QR as one A5 page for the wall. Admins only (the database gives nobody else the code).
const CheckInPrint = () => {
	const q = useCheckInSetup();
	if (q.isError && !q.data) return <ErrorState title="Couldn’t load the QR" onRetry={q.refetch} />;
	if (!q.data) return null;
	return (
		<div className="wall-wrap">
			<style>{CSS}</style>
			<div className="no-print bar">
				<button type="button" onClick={() => window.print()}>
					Print / Save as PDF
				</button>
			</div>
			<article className="wall">
				<h1>Staff check-in</h1>
				<div className="qr" role="img" aria-label="QR code" dangerouslySetInnerHTML={{ __html: renderSVG(q.data.code, { ecc: "M", border: 2 }) }} />
				<p>
					Open the POS, go to My profile
					<br />
					and tap <strong>Check in</strong>.
				</p>
			</article>
		</div>
	);
};

const CSS = `
.wall-wrap{background:#eee;min-height:100vh;padding:24px 0;color:#111}
.wall-wrap .bar{text-align:center;margin-bottom:16px}.wall-wrap .bar button{background:#1f1a14;color:#fff;border-radius:8px;padding:10px 18px;font-weight:600}
.wall{background:#fff;width:148mm;max-width:100%;min-height:209mm;margin:0 auto;box-sizing:border-box;padding:14mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.wall h1{font-size:34pt;font-weight:700;line-height:1.1;margin:0}.wall .qr{width:86mm;max-width:100%;margin:10mm 0}.wall .qr svg{display:block;width:100%;height:auto}.wall p{font-size:17pt;line-height:1.45;margin:0}
@media print{@page{size:A5;margin:0}.wall-wrap{background:#fff;padding:0}.no-print{display:none}}
`;

export default CheckInPrint;
