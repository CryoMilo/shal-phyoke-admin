import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Plus } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { fieldBox } from "../ui/fieldStyles";
import { homePictureUrl, uploadCardPicture, uploadHomePicture } from "../../api/pillow";
import { cardLook, dishMove, dishPos } from "../../order/logic";
import { Segmented } from "../ui/Segmented";
import { showToast } from "../../utils/toastUtils";
import { SWATCHES, TEXT_SWATCHES } from "./appHome";

// App home sheets (approved mockups H2 and H3, 2026-12-23). Pictures upload as soon as they are picked; Save writes the setting.

const Label = ({ htmlFor, children }) => (
	<label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium">
		{children}
	</label>
);

// "Replace picture": a file button that uploads the picture made smaller and hands back its path.
export const PicturePick = ({ id, has, max, hint, onPath, folder, upload = (file) => uploadHomePicture(file, max, folder) }) => {
	const input = useRef(null);
	const [busy, setBusy] = useState(false);
	const pick = async (file) => {
		if (!file) return;
		setBusy(true);
		try {
			onPath(await upload(file));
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

// The card as the app draws it (src/order/order.css, .cat): one flat colour, title on top, the cut-out dish at the bottom right.
// With onPos the dish can be dragged (or moved with the arrow keys).
export const CardPreview = ({ title, sub, colour, text, wide, picture, pos, onPos, className = "" }) => {
	const box = useRef(null);
	const from = useRef(null); // where the finger and the dish were when the drag began
	const at = dishPos(pos);
	const put = (x, y) => onPos(dishPos({ ...at, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));
	const drag = picture && onPos && {
		tabIndex: 0,
		role: "group",
		"aria-label": "Dish position: drag it, or use the arrow keys",
		"data-vaul-no-drag": true, // on phones the sheet would follow the finger too
		onPointerDown: (e) => {
			e.currentTarget.setPointerCapture?.(e.pointerId);
			from.current = { px: e.clientX, py: e.clientY, x: at.x, y: at.y };
		},
		onPointerMove: (e) => {
			const f = from.current;
			if (f) put(f.x + ((e.clientX - f.px) / (box.current.offsetWidth || 1)) * 100, f.y + ((e.clientY - f.py) / (box.current.offsetHeight || 1)) * 100);
		},
		onPointerUp: () => (from.current = null),
		onPointerCancel: () => (from.current = null),
		onKeyDown: (e) => {
			const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
			if (!step) return;
			e.preventDefault();
			put(at.x + step[0], at.y + step[1]);
		},
	};
	const long = title.length > 9;
	const size = !picture ? "text-[18px]" : wide ? (long ? "text-[20px]" : "text-[32px]") : long ? "text-[18px]" : "text-[24px]";
	return (
		<div
			{...drag}
			className={`${className} ${drag ? "cursor-grab touch-none select-none outline-none focus-visible:ring-4 focus-visible:ring-primary active:cursor-grabbing" : ""} relative flex flex-col overflow-hidden rounded-2xl border-[2.5px] border-[#1f1a14] px-3.5 shadow-[4px_4px_0_#1f1a14] ${picture ? `pt-2.5 pb-3.5 ${wide ? "h-[184px]" : "h-[196px]"}` : "min-h-16 py-3.5"}`}
			style={{ background: colour, color: text }}>
			<span className={`relative z-10 ${wide && long && picture ? "max-w-[46%]" : ""}`}>
				<b className={`block font-extrabold leading-normal ${size}`}>{title}</b>
				{picture && <span className="block text-[13px] font-semibold leading-normal">{sub}</span>}
			</span>
			{picture && (
				<span ref={box} className={wide ? `absolute -bottom-3.5 -right-6 top-3.5 ${long ? "w-[58%]" : "w-[76%]"}` : "relative -mb-[30px] -ml-2 -mr-6 mt-1 min-h-0 flex-1"}>
					<img src={picture} alt="" draggable="false" style={{ transform: dishMove(pos) }} className="absolute inset-0 size-full object-contain object-[75%_bottom] drop-shadow-[5px_6px_0_rgba(31,26,20,.32)]" />
				</span>
			)}
		</div>
	);
};

// All the cards as a customer sees them, two in a row or one across. The one being edited (cat) can be dragged here too.
export const HomePreview = ({ cards, cat, onPos }) => (
	<div className="mx-auto grid max-w-[358px] grid-cols-2 gap-x-3.5 gap-y-4 rounded-xl">
		{cards.map((c) => (
			<CardPreview key={c.cat} {...c} picture={c.path && homePictureUrl(c.path)} className={c.wide ? "col-span-2" : ""} onPos={c.cat === cat ? onPos : undefined} />
		))}
	</div>
);

// The same card in a list row: its colour, its dish, and a full or half width shape.
export const CardThumb = ({ colour, wide, picture }) => (
	<span className="flex w-[74px] flex-none">
		<span className={`h-11 overflow-hidden rounded-[9px] border border-base-300 ${wide ? "w-full" : "w-9"}`} style={{ background: colour }}>
			{picture && <img src={picture} alt="" className="size-full object-contain object-right-bottom" />}
		</span>
	</span>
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

const VIEWS = [
	{ value: "card", label: "This card" },
	{ value: "home", label: "Whole Home" },
];
const WIDTHS = [
	{ value: "full", label: "Full width" },
	{ value: "half", label: "Half width" },
];

// H2: edit a category card, with a live preview. Empty titles fall back to the app's own.
export const CardSheet = ({ card, place, fallback, sub, draw, onClose, onSave, saving }) => {
	const [v, setV] = useState(card ?? {});
	const [view, setView] = useState("card");
	useEffect(() => setV(card ?? {}), [card]);
	const onPos = (pos) => setV((x) => ({ ...x, pos }));
	const { colour, text, width, path, pos } = cardLook(v);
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
			<Segmented className="mb-4" options={VIEWS} value={view} onChange={setView} />
			{view === "home" ? (
				<HomePreview cards={draw(v)} cat={v.cat} onPos={onPos} />
			) : (
				<CardPreview
					className={width === "full" ? "w-full max-w-[358px] mx-auto" : "w-[172px] mx-auto"}
					title={v.my?.trim() || fallback.my}
					sub={sub}
					colour={colour}
					text={text}
					wide={width === "full"}
					picture={path && homePictureUrl(path)}
					pos={pos}
					onPos={onPos}
				/>
			)}
			{path && (
				<div className="mt-5">
					<div className="flex items-center justify-between">
						<Label htmlFor="dish-size">Dish size</Label>
						<button type="button" disabled={!v.pos} onClick={() => onPos(null)} className="press min-h-10 text-[13px] font-semibold text-secondary disabled:opacity-40">
							Reset dish
						</button>
					</div>
					<input id="dish-size" type="range" min="50" max="200" step="5" className="range range-primary range-sm w-full" data-vaul-no-drag value={Math.round(dishPos(pos).z * 100)} onChange={(e) => onPos({ ...dishPos(pos), z: Number(e.target.value) / 100 })} />
					<p className="mt-1.5 text-[12.5px] text-muted">Drag the dish in the preview to move it.</p>
				</div>
			)}
			<div className="mt-5">
				<Label>Width</Label>
				<Segmented options={WIDTHS} value={width} onChange={(w) => setV({ ...v, width: w })} />
			</div>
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
				<PicturePick id="card-pic" has={!!path} upload={uploadCardPicture} hint="One dish with its background removed (PNG or WebP). Empty edges are trimmed" onPath={(path) => setV((x) => ({ ...x, path, pos: null }))} />
			</div>
			<Swatches label="Background colour" list={SWATCHES} value={colour} onPick={(color) => setV({ ...v, color })} />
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
