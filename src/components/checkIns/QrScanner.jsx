import { useRef } from "react";
import { Button } from "../ui/Button";
import { useCamera } from "./useCamera";

// The browser's own QR reader where it has one (Android); jsQR, loaded only then, elsewhere (iPhone).
const makeReader = async () => {
	const formats = await window.BarcodeDetector?.getSupportedFormats?.().catch(() => []);
	if (formats?.includes("qr_code")) {
		const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
		return async (video) => (await detector.detect(video))[0]?.rawValue;
	}
	const { default: jsQR } = await import("jsqr");
	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	return async (video) => {
		if (!video.videoWidth) return null;
		const scale = Math.min(1, 640 / video.videoWidth);
		canvas.width = video.videoWidth * scale;
		canvas.height = video.videoHeight * scale;
		ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
		const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
		return jsQR(data, width, height)?.data;
	};
};

// The back camera with a frame. onRead gets each different QR once; it returns false when busy, to get it again.
export default function QrScanner({ onRead }) {
	const report = useRef(onRead);
	report.current = onRead;
	const { video, off, retry } = useCamera("environment", (el, fail) => {
		let closed = false;
		let timer;
		let last;
		(async () => {
			const read = await makeReader();
			const look = async () => {
				if (closed) return;
				const text = await read(el).catch(() => null); // a frame that isn't ready yet
				if (closed) return;
				if (text && text !== last && report.current(text) !== false) last = text;
				timer = setTimeout(look, 250);
			};
			look();
		})().catch(fail);
		return () => {
			closed = true;
			clearTimeout(timer);
		};
	});

	if (off)
		return (
			<div role="alert" className="grid h-[392px] max-h-[55dvh] place-content-center justify-items-center gap-3 rounded-box bg-base-200 px-6 text-center">
				<p className="text-sm">The camera is off. Allow it for this site, then try again.</p>
				<Button variant="outline" size="sm" onClick={retry}>
					Try again
				</Button>
			</div>
		);
	return (
		<div className="relative h-[392px] max-h-[55dvh] overflow-hidden rounded-box bg-neutral" data-vaul-no-drag>
			<video ref={video} muted playsInline aria-label="Camera" className="size-full object-cover" />
			<span aria-hidden className="absolute inset-x-12 inset-y-14 rounded-[20px] border-[3px] border-primary" />
		</div>
	);
}
