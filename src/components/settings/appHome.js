// Pictures in the bucket's home/ folder that no banner or card uses any more: replaced, deleted, or picked and never saved.
// Anything under a day old stays: it may sit in a sheet someone has open.
export const unusedPictures = (files, home, now = Date.now()) => {
	const used = new Set([...(home?.banners ?? []), ...(home?.cards ?? [])].map((x) => x.path).filter(Boolean));
	return files
		.filter((f) => now - Date.parse(f.created_at) > 86_400_000)
		.map((f) => `home/${f.name}`)
		.filter((p) => !used.has(p));
};

export const moveItem = (list, from, to) => {
	const next = [...list];
	const [x] = next.splice(from, 1);
	next.splice(Math.max(0, Math.min(to, next.length)), 0, x);
	return next;
};

export const TEXT_SWATCHES = ["#1c1a17", "#ffffff"];
// The Order App's own colours.
export const SWATCHES = ["#f0924c", "#f2c12e", "#3b7d3e", "#ffd9b8", "#bfe3c0", "#fffaf0"];
