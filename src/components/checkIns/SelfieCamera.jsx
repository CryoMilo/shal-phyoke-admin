import { useState } from "react";
import { Button } from "../ui/Button";
import { useCamera } from "./useCamera";

const LONG_SIDE = 1280;
const snap = (video) => {
	const scale = Math.min(1, LONG_SIDE / Math.max(video.videoWidth, video.videoHeight));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(video.videoWidth * scale);
	canvas.height = Math.round(video.videoHeight * scale);
	canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
	return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
};

// The front camera with one button. There is no way to pick a saved picture. onPhoto gets a JPEG.
export default function SelfieCamera({ onPhoto }) {
	const [live, setLive] = useState(false);
	const { video, off, retry } = useCamera("user", () => setLive(true));
	const take = async () => {
		const blob = await snap(video.current);
		if (blob) onPhoto(blob);
	};
	if (off)
		return (
			<div role="alert" className="mx-3.5 grid min-h-0 flex-1 place-content-center justify-items-center gap-3 rounded-[14px] bg-white/10 px-6 text-center">
				<p className="text-sm">The camera is off. Allow it for this site, then try again.</p>
				<Button size="sm" onClick={retry}>
					Try again
				</Button>
			</div>
		);
	return (
		<>
			<div className="mx-3.5 min-h-0 flex-1 overflow-hidden rounded-[14px] bg-white/10">
				{/* Mirrored like every selfie camera; the photo itself is not. */}
				<video ref={video} muted playsInline aria-label="Camera" className="size-full -scale-x-100 object-cover" />
			</div>
			<button
				type="button"
				disabled={!live}
				onClick={take}
				className="press mx-auto mb-1.5 mt-4 flex flex-col items-center gap-[7px] rounded-xl text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50">
				<span aria-hidden className="m-[3px] size-[68px] rounded-full border-4 border-neutral-950 bg-white ring-[3px] ring-white" />
				Take photo
			</button>
		</>
	);
}
