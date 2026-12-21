import { supabase } from "../services/supabase";
import { run } from "./client";

// The long side at most `max`, never bigger than the photo.
export const fitSize = (w, h, max = 600) => {
	const k = Math.min(1, max / Math.max(w, h));
	return { w: Math.round(w * k), h: Math.round(h * k) };
};

// A 600 px WebP: menu photos load fast on the order page (and cost less egress). Null when the browser can't.
const toWebp = async (file) => {
	if (!file.type?.startsWith("image/") || typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
	try {
		const img = await createImageBitmap(file);
		const { w, h } = fitSize(img.width, img.height);
		const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
		canvas.getContext("2d").drawImage(img, 0, 0, w, h);
		const blob = await new Promise((done) => canvas.toBlob(done, "image/webp", 0.82));
		return blob?.type === "image/webp" ? blob : null; // Safari < 14 gives PNG back: keep the original then
	} catch {
		return null;
	}
};

// Uploads under a unique name and returns the public URL. Names are unique, so a year's cache is safe.
export const uploadImage = async (bucket, file, folder) => {
	const webp = await toWebp(file);
	const ext = webp ? "webp" : file.name.split(".").pop();
	const name = `${Date.now()}-${Math.random().toString(36).substring(7)}.${ext}`;
	const path = folder ? `${folder}/${name}` : name;
	await run(supabase.storage.from(bucket).upload(path, webp ?? file, { cacheControl: "31536000", contentType: webp ? "image/webp" : file.type }));
	return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
};

// Takes the public URL the app stored and removes that object.
export const removeImageByUrl = async (bucket, publicUrl) => {
	const parts = new URL(publicUrl).pathname.split("/");
	await run(supabase.storage.from(bucket).remove([parts.slice(parts.indexOf("object") + 2).join("/")]));
};
