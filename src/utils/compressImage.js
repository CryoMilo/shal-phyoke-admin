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
