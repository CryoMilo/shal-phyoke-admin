import { CircleUserRound, Pointer, ScanLine } from "lucide-react";
import { renderSVG } from "uqr";
import { useCheckInSetup } from "../queries/checkIns";
import { ErrorState } from "../components/ui/ErrorState";

// The staff check-in QR as one A4 page for the wall, in the Order App's look (approved mockup 2026-12-25-qr-print-final).
// Admins only (the database gives nobody else the code).
const CheckInPrint = () => {
	const q = useCheckInSetup();
	if (q.isError && !q.data) return <ErrorState title="Couldn’t load the QR" onRetry={q.refetch} />;
	if (!q.data) return null;
	return (
		<div className="wall-wrap">
			<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;800&family=Noto+Sans+Myanmar:wght@600;800&display=swap" />
			<style>{CSS}</style>
			<div className="no-print bar">
				<button type="button" onClick={() => window.print()}>
					Print / Save as PDF
				</button>
			</div>
			<article className="wall" lang="my">
				<span className="logo">
					<img src="/logo.svg" alt="Shal Phyoke" />
				</span>
				<img className="dog" src="/pillow-waiting.webp" alt="" />
				<div className="bub">ရောက်ပြီလား?</div>
				<section className="card">
					<h1>ဝန်ထမ်း Check in / out</h1>
					<div className="qr" role="img" aria-label="QR code" dangerouslySetInnerHTML={{ __html: renderSVG(q.data.code, { ecc: "M", border: 2, blackColor: "#1f1a14", whiteColor: "#fffaf0" }) }} />
				</section>
				<ol>
					<li>
						<i>1</i>
						<CircleUserRound aria-hidden />
						<p>
							<b>My profile</b> ကို
							<br />
							ဖွင့်ပါ
						</p>
					</li>
					<li>
						<i>2</i>
						<Pointer aria-hidden />
						<p>
							<b>Check in</b> ကို
							<br />
							နှိပ်ပါ
						</p>
					</li>
					<li>
						<i>3</i>
						<ScanLine aria-hidden />
						<p>
							ဒီ QR ကို
							<br />
							<b>scan</b> ဖတ်ပါ
						</p>
					</li>
				</ol>
				<p className="foot">
					အိမ်ပြန်ခါနီးရင် <b>Check out</b> ကို နှိပ်ပြီး ပြန် scan ဖတ်ပါ
				</p>
			</article>
		</div>
	);
};

// 148u is the width of A4; on a phone it shrinks so the whole page fits the screen.
const CSS = `
.wall-wrap{--u:min(calc(210mm/148),calc((100vw - 24px)/148));background:#eee;min-height:100vh;padding:24px 0;color:#1f1a14}
.wall-wrap .bar{text-align:center;margin-bottom:16px}.wall-wrap .bar button{background:#1f1a14;color:#fff;border-radius:8px;padding:10px 18px;font-weight:600}
.wall{--ink:#1f1a14;--card:#fffaf0;--b:.8u solid var(--ink);--sh:1.5u 1.5u 0 var(--ink);position:relative;width:148u;height:209.3u;margin:0 auto;overflow:hidden;background:#f2c12e;font-family:"Poppins","Noto Sans Myanmar",sans-serif;font-weight:600;line-height:1.65;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.wall *{box-sizing:border-box}.wall b{font-weight:800}
.wall .logo{position:absolute;left:9u;top:9u;width:18u;height:18u;background:var(--card);border:var(--b);border-radius:4u;display:grid;place-items:center}.wall .logo img{width:15u}
.wall .dog{position:absolute;left:-2u;top:-6u;width:124u;max-width:none;filter:drop-shadow(1.3u 1.5u 0 rgba(31,26,20,.32))}
.wall .bub{position:absolute;right:10.5u;top:33u;background:var(--card);border:var(--b);border-radius:5u;box-shadow:var(--sh);padding:1.6u 5u;font-size:5.64u;font-weight:800}
.wall .bub::after{content:"";position:absolute;left:-2.75u;top:50%;width:4u;height:4u;margin-top:-2u;border-radius:0 0 0 .5u;background:var(--card);border:solid var(--ink);border-width:0 0 .8u .8u;transform:rotate(45deg)}
.wall .card{position:absolute;left:14u;right:14u;top:66u;height:94u;background:var(--card);border:var(--b);border-radius:6u;box-shadow:var(--sh);text-align:center;padding-top:2.5u}
.wall h1{margin:0;font-size:7.06u;font-weight:800;line-height:1.6}
.wall .qr{width:77u;margin:0 auto}.wall .qr svg{display:block;width:100%;height:auto}
.wall ol{position:absolute;left:14u;right:14u;top:165u;display:grid;grid-template-columns:1fr 1fr 1fr;gap:3.5u;margin:0;padding:0;list-style:none}
.wall li{position:relative;height:29u;background:var(--card);border:var(--b);border-radius:4u;padding:2.6u 1.5u 0;display:flex;flex-direction:column;align-items:center;text-align:center;font-size:3.53u;line-height:1.6}
.wall li svg{width:9u;height:9u;stroke-width:2.4}.wall p{margin:0}
.wall li i{position:absolute;left:-2u;top:-2.5u;width:7.5u;height:7.5u;border-radius:50%;background:var(--ink);color:var(--card);display:grid;place-items:center;font-size:4.23u;font-style:normal;font-weight:800;line-height:1}
.wall .foot{position:absolute;left:0;right:0;bottom:5u;text-align:center;font-size:3.7u}
@media print{@page{size:A4;margin:0}html,body{background:#f2c12e}.wall-wrap{--u:calc(210mm/148);background:none;min-height:0;padding:0}.wall{margin:0;height:296.8mm}.no-print{display:none}}
`.replace(/(-?[\d.]+)u\b/g, "calc(var(--u)*$1)");

export default CheckInPrint;
