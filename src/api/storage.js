import { supabase } from "../services/supabase";
import { run } from "./client";

// Uploads under a unique name and returns the public URL.
export const uploadImage = async (bucket, file, folder) => {
	const ext = file.name.split(".").pop();
	const name = `${Date.now()}-${Math.random().toString(36).substring(7)}.${ext}`;
	const path = folder ? `${folder}/${name}` : name;
	await run(supabase.storage.from(bucket).upload(path, file));
	return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
};

// Takes the public URL the app stored and removes that object.
export const removeImageByUrl = async (bucket, publicUrl) => {
	const parts = new URL(publicUrl).pathname.split("/");
	await run(supabase.storage.from(bucket).remove([parts.slice(parts.indexOf("object") + 2).join("/")]));
};
