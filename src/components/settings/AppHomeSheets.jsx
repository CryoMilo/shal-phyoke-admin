import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Plus } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { fieldBox } from "../ui/fieldStyles";
import { homePictureUrl, uploadHomePicture } from "../../api/pillow";
import { showToast } from "../../utils/toastUtils";
import { SWATCHES, TEXT_SWATCHES } from "./appHome";

// App home sheets (approved mockups H2 and H3, 2026-12-23). Pictures upload as soon as they are picked; Save writes the setting.

const Label = ({ htmlFor, children }) => (
	<label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium">
		{children}
	</label>
);

// "Replace picture": a file button that uploads the picture made smaller and hands back its path.
export const PicturePick = ({ id, has, max, hint, onPath, folder }) => {
	const input = useRef(null);
	const [busy, setBusy] = useState(false);
	const pick = async (file) => {
		if (!file) return;
		setBusy(true);
		try {
			onPath(await uploadHomePicture(file, max, folder));
		} catch (e) {
			showToast(e.message || "Couldn't upload the picture", "error");
		} finally {
			setBusy(false);
			input.current.value = "";
		}
	};
	return (
		<div className="flex items-center gap-3">
			<input id={id} ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
			<Button variant="secondary" loading={busy} onClick={() => input.current.click()}>
				<ImagePlus className="size-4" aria-hidden />
				{has ? "Replace picture" : "Add picture"}
			</Button>
			<span className="text-[12.5px] leading-snug text-muted">{hint}</span>
		</div>
	);
};

// The card as the app draws it: colour behind the title, the picture on the right with the blend over its left 42%.
export const CardPreview = ({ title, sub, colour, text = "#1c1a17", picture, small = false }) => (
	<div
		className={`relative flex items-center overflow-hidden ${small ? "h-11 w-[74px] flex-none rounded-[9px]" : "h-[118px] rounded-[18px] px-[18px] shadow-card"}`}
		style={{ background: colour }}>
		<span
			className={`absolute inset-y-0 right-0 bg-cover bg-center ${small ? "w-[64%]" : "w-[62%]"}`}
			style={{
				backgroundImage: picture ? `url("${picture}")` : "linear-gradient(160deg,#d9c3a0,#c7a97c)",
				maskImage: "linear-gradient(to right, transparent 0, #000 42%)",
				WebkitMaskImage: "linear-gradient(to right, transparent 0, #000 42%)",
			}}
		/>
		{!small && (
			<span className="relative" style={{ color: text }}>
				<b className="block text-[22px] font-black leading-[1.45]">{title}</b>
				<em className="text-xs font-semibold not-italic opacity-75">{sub}</em>
			</span>
		)}
	</div>
);

// A row of colour dots plus "+" for any other colour.
const Swatches = ({ label, list, value, onPick }) => {
	const custom = value && !list.includes(value);
	return (
		<div className="mt-4">
			<Label>{label}</Label>
			<div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={label}>
				{list.map((c) => (
					<button
						key={c}
						type="button"
						role="radio"
						aria-checked={value === c}
						aria-label={c}
						onClick={() => onPick(c)}
						className={`press grid size-10 place-items-center rounded-full border border-base-300 ${value === c ? "ring-2 ring-base-content ring-offset-2 ring-offset-base-100" : ""}`}
						style={{ background: c }}>
						{value === c && <Check className={`size-4 ${c === "#1c1a17" ? "text-white" : "text-[#1c1a17]"}`} aria-hidden />}
					</button>
				))}
				<label
					className={`press relative grid size-10 cursor-pointer place-items-center rounded-full border-2 border-dashed border-base-300 ${custom ? "ring-2 ring-base-content ring-offset-2 ring-offset-base-100" : ""}`}
					style={custom ? { background: value, borderStyle: "solid" } : undefined}>
					<Plus className="size-4" aria-hidden />
					<input type="color" aria-label={`Another ${label.toLowerCase()}`} className="absolute inset-0 cursor-pointer opacity-0" value={value || "#000000"} onChange={(e) => onPick(e.target.value)} />
				</label>
			</div>
		</div>
	);
};

// H2: edit a category card, with a live preview. Empty titles fall back to the app's own.
export const CardSheet = ({ card, place, fallback, sub, defaultPicture, onClose, onSave, saving }) => {
	const [v, setV] = useState(card ?? {});
	useEffect(() => setV(card ?? {}), [card]);
	const colour = v.color || fallback.colour;
	const text = v.text || TEXT_SWATCHES[0];
	return (
		<Sheet
			open={!!card}
			onOpenChange={(o) => !o && onClose()}
			title={`${fallback.en} card`}
			description={`Shown ${place} on the app's Home`}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Close
					</Button>
					<Button loading={saving} onClick={() => onSave({ ...v, my: v.my?.trim() ?? "", en: v.en?.trim() ?? "" })}>
						Save
					</Button>
				</>
			}>
			<CardPreview title={v.my?.trim() || fallback.my} sub={sub} colour={colour} text={text} picture={v.path ? homePictureUrl(v.path) : defaultPicture} />
			<div className="mt-4 grid grid-cols-2 gap-3">
				<div>
					<Label htmlFor="card-my">Burmese title</Label>
					<input id="card-my" className={fieldBox()} value={v.my ?? ""} placeholder={fallback.my} maxLength={40} onChange={(e) => setV({ ...v, my: e.target.value })} />
				</div>
				<div>
					<Label htmlFor="card-en">English title</Label>
					<input id="card-en" className={fieldBox()} value={v.en ?? ""} placeholder={fallback.en} maxLength={40} onChange={(e) => setV({ ...v, en: e.target.value })} />
				</div>
			</div>
			<div className="mt-4">
				<Label htmlFor="card-pic">Picture</Label>
				<PicturePick id="card-pic" has={!!v.path} max={1200} hint="Made smaller before upload" onPath={(path) => setV((x) => ({ ...x, path }))} />
			</div>
			<Swatches label="Card colour" list={SWATCHES} value={colour} onPick={(color) => setV({ ...v, color })} />
			<Swatches label="Text colour" list={TEXT_SWATCHES} value={text} onPick={(t) => setV({ ...v, text: t })} />
		</Sheet>
	);
};

// H3: a banner is a name only admins see and a wide picture. A new one says Cancel, a saved one Delete.
export const BannerSheet = ({ banner, onClose, onSave, onDelete, saving }) => {
	const [v, setV] = useState(banner ?? {});
	useEffect(() => setV(banner ?? {}), [banner]);
	const isNew = !banner?.path;
	return (
		<Sheet
			open={!!banner}
			onOpenChange={(o) => !o && onClose()}
			title={isNew ? "New banner" : v.name || "Banner"}
			description="Full width at the top of Home, can't be tapped"
			footer={
				<>
					<Button variant="danger" onClick={isNew ? onClose : onDelete}>
						{isNew ? "Cancel" : "Delete"}
					</Button>
					<Button loading={saving} disabled={!v.path} onClick={() => onSave({ ...v, name: v.name?.trim() ?? "" })}>
						Save
					</Button>
				</>
			}>
			<Label htmlFor="banner-name">Name (only you see it)</Label>
			<input id="banner-name" className={fieldBox()} value={v.name ?? ""} maxLength={40} placeholder="Set C promo" onChange={(e) => setV({ ...v, name: e.target.value })} />
			<div className="mt-4">
				<Label htmlFor="banner-pic">Picture</Label>
				<div className="mb-3 aspect-[390/200] overflow-hidden rounded-xl bg-base-200">
					{v.path && <img src={homePictureUrl(v.path)} alt="" className="size-full object-cover" />}
				</div>
				<PicturePick id="banner-pic" has={!!v.path} max={1600} hint="Wide picture, about 2:1. Made smaller before upload" onPath={(path) => setV((x) => ({ ...x, path }))} />
			</div>
		</Sheet>
	);
};
