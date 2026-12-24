// Proof photos come straight off phone cameras (often 3–8 MB). Shrink to 1280 px JPEG before upload.
export const compressImage = async (file, max = 1280, quality = 0.75) => {
	if (typeof createImageBitmap !== "function") return file;
	const bitmap = await createImageBitmap(file);
	const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close?.();
	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read the photo"))), "image/jpeg", quality)
	);
};

// The box around everything you can see in RGBA pixels, or null when it is all transparent.
export const visibleBox = (data, w, h) => {
	let [x0, y0, x1, y1] = [w, h, -1, -1];
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++)
			if (data[(y * w + x) * 4 + 3] > 16) {
				if (x < x0) x0 = x;
				if (x > x1) x1 = x;
				if (y < y0) y0 = y;
				y1 = y;
			}
	return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
};

// A cut-out dish: keeps its transparency (WebP, or PNG where the browser can't), without the empty edges a background remover leaves.
export const compressCutout = async (file, max = 900) => {
	const bitmap = await createImageBitmap(file);
	const draw = (box, long) => {
		const k = Math.min(1, long / Math.max(box.w, box.h));
		const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(box.w * k)), height: Math.max(1, Math.round(box.h * k)) });
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		ctx.drawImage(bitmap, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
		return { canvas, ctx, k };
	};
	const whole = draw({ x: 0, y: 0, w: bitmap.width, h: bitmap.height }, 1600);
	const { width, height } = whole.canvas;
	const seen = visibleBox(whole.ctx.getImageData(0, 0, width, height).data, width, height);
	if (!seen) throw new Error("This picture is empty");
	const { canvas } = draw({ x: seen.x / whole.k, y: seen.y / whole.k, w: seen.w / whole.k, h: seen.h / whole.k }, max);
	bitmap.close?.();
	return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read the picture"))), "image/webp", 0.86));
};
