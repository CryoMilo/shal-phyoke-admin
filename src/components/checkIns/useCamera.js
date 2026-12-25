import { useEffect, useRef, useState } from "react";

// A live camera in a <video ref={video}>. onLive(video, fail) runs once it plays and may return a clean-up.
// off: the camera was refused or is missing; retry() asks again.
export const useCamera = (facingMode, onLive) => {
	const video = useRef(null);
	const live = useRef(onLive);
	live.current = onLive;
	const [tries, setTries] = useState(0);
	const [off, setOff] = useState(false);

	useEffect(() => {
		let closed = false;
		let stream;
		let done;
		const stop = () => stream?.getTracks().forEach((t) => t.stop());
		const fail = () => {
			if (closed) return;
			stop();
			stream = null;
			setOff(true);
		};
		(async () => {
			try {
				stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode, width: { ideal: 1280 } }, audio: false });
				if (closed) return stop();
				video.current.srcObject = stream;
				await video.current.play();
				if (!closed) done = live.current?.(video.current, fail);
			} catch {
				fail();
			}
		})();
		return () => {
			closed = true;
			done?.();
			stop();
		};
	}, [tries, facingMode]);

	const retry = () => {
		setOff(false);
		setTries((n) => n + 1);
	};
	return { video, off, retry };
};
