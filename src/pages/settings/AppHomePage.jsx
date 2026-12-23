import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { GripVertical, Plus } from "lucide-react";
import { useOrderPage, useSaveOrderPage } from "../../queries/pillow";
import { useMenuItems } from "../../queries/menu";
import { homePictureUrl, pruneHomePictures } from "../../api/pillow";
import { useShellHeader } from "../../components/shell/useShellHeader";
import { ErrorState } from "../../components/ui/ErrorState";
import { Group, Switch } from "../../components/settings/parts";
import { BannerSheet, CardPreview, CardSheet } from "../../components/settings/AppHomeSheets";
import { cardRows, moveItem } from "../../components/settings/appHome";
import { cardPicture, catOf, catTitle, categoryColour, homeTags, tagItems, tagOf } from "../../order/logic";

const nth = (n) => {
	const s = ["th", "st", "nd", "rd"];
	return n + (s[((n % 100) - 20) % 10] || s[n % 100] || s[0]);
};

// Rows you drag by the grip (or move with the arrow keys on it). Each drop saves the new order.
const SortRows = ({ items, keyOf, label, onMove, children }) => {
	const [drag, setDrag] = useState(null); // {from, dy, h}
	const start = useRef(0);
	const to = drag ? Math.max(0, Math.min(items.length - 1, drag.from + Math.round(drag.dy / drag.h))) : null;
	return items.map((item, i) => {
		const moving = drag?.from === i;
		const shift = drag && !moving ? (i > drag.from && i <= to ? -drag.h : i < drag.from && i >= to ? drag.h : 0) : 0;
		return (
			<div
				key={keyOf(item)}
				className={`relative flex min-h-[64px] items-center gap-3 border-t border-base-200 bg-base-100 px-3 first:border-0 ${moving ? "z-10 shadow-raised" : "transition-transform"}`}
				style={{ transform: `translateY(${moving ? drag.dy : shift}px)` }}>
				<button
					type="button"
					aria-label={`Move ${label(item)}`}
					className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-base-content/40 outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
					onKeyDown={(e) => {
						if (e.key === "ArrowUp" && i > 0) onMove(i, i - 1);
						if (e.key === "ArrowDown" && i < items.length - 1) onMove(i, i + 1);
					}}
					onPointerDown={(e) => {
						e.currentTarget.setPointerCapture(e.pointerId);
						start.current = e.clientY;
						setDrag({ from: i, dy: 0, h: e.currentTarget.parentElement.offsetHeight });
					}}
					onPointerMove={(e) => drag && setDrag({ ...drag, dy: e.clientY - start.current })}
					onPointerUp={() => {
						if (drag && to !== drag.from) onMove(drag.from, to);
						setDrag(null);
					}}
					onPointerCancel={() => setDrag(null)}>
					<GripVertical className="size-5" aria-hidden />
				</button>
				{children(item, i)}
			</div>
		);
	});
};

// Order requests › App home (approved mockup H1, 2026-12-23): the order page's banners and category cards.
const AppHomePage = () => {
	useShellHeader({ backTo: "/order-requests", backLabel: "Requests", title: "App home" });
	const { data: page = {}, isLoading, error, refetch } = useOrderPage();
	const save = useSaveOrderPage();
	const { items = [] } = useMenuItems();
	const [banner, setBanner] = useState(null);
	const [card, setCard] = useState(null);
	const home = page.home ?? {};
	const banners = home.banners ?? [];
	const live = items.filter((i) => !i.archived_at && i.is_regular !== false);
	const count = (cat) => (tagOf(cat) ? tagItems(cat, live) : live.filter((i) => catOf(i) === cat)).length;
	const cats = [...new Set(live.map(catOf)), ...homeTags(live)];
	const cards = cardRows(cats, home.cards);
	const put = (patch) => {
		const next = { ...home, ...patch };
		// Saved cards for a category or tag with no dishes right now aren't listed; keep them for when it has dishes again.
		if (patch.cards) next.cards = [...patch.cards, ...(home.cards ?? []).filter((s) => !patch.cards.some((c) => c.cat === s.cat))];
		return save.mutateAsync({ ...page, home: next }).then((r) => {
			pruneHomePictures().catch(() => {}); // a missed clean-up only leaves a picture behind
			return r;
		});
	};
	const fallbackOf = (cat) => ({ my: catTitle(cat, "my", true), en: catTitle(cat, "en"), colour: categoryColour(cards.findIndex((c) => c.cat === cat)) });

	// Saving writes the whole order page setting: never from a failed read, or it would wipe the other keys.
	if (error) return <ErrorState message={error.message} onRetry={refetch} />;
	if (isLoading) return <div className="skeleton mx-auto mt-4 h-64 max-w-xl rounded-xl" />;
	return (
		<div className="mx-auto max-w-xl pb-10">
			<div className="mb-2 hidden items-center gap-2 lg:flex">
				<Link to="/order-requests" className="text-[15px] text-muted hover:text-base-content">
					Order requests
				</Link>
				<span className="text-muted">/</span>
				<h1 className="text-xl font-semibold">App home</h1>
			</div>

			<Group title="Banners" help="Top of Home · slides by itself">
				<SortRows items={banners} keyOf={(b) => b.id} label={(b) => b.name || "banner"} onMove={(a, b) => put({ banners: moveItem(banners, a, b) })}>
					{(b) => (
						<>
							<button type="button" onClick={() => setBanner(b)} className="press flex min-w-0 flex-1 items-center gap-3 py-2 text-left">
								<img src={homePictureUrl(b.path)} alt="" className="h-[54px] w-24 flex-none rounded-lg bg-base-200 object-cover" />
								<span className="min-w-0">
									<span className={`block truncate text-[15px] ${b.on === false ? "text-muted" : ""}`}>{b.name || "Banner"}</span>
									<span className="block text-[13px] text-muted">Picture only</span>
								</span>
							</button>
							<Switch on={b.on !== false} label={`Show ${b.name || "banner"}`} onChange={(on) => put({ banners: banners.map((x) => (x.id === b.id ? { ...x, on } : x)) })} />
						</>
					)}
				</SortRows>
				<button
					type="button"
					onClick={() => setBanner({ id: crypto.randomUUID(), name: "", on: true })}
					className="press flex w-full items-center justify-center gap-1.5 border-t border-base-200 py-3 text-[14px] font-semibold text-secondary first:border-0">
					<Plus className="size-4" aria-hidden />
					Add banner
				</button>
			</Group>

			<Group title="Cards" help="Drag to reorder. Off hides the card; its dishes stay on the menu. Tag cards start off.">
				<SortRows items={cards} keyOf={(c) => c.cat} label={(c) => catTitle(c.cat, "en")} onMove={(a, b) => put({ cards: moveItem(cards, a, b) })}>
					{(c, i) => {
						const fb = fallbackOf(c.cat);
						return (
							<>
								<button type="button" onClick={() => setCard({ ...c, place: nth(i + 1) })} className="press flex min-w-0 flex-1 items-center gap-3 py-2 text-left">
									<CardPreview small colour={c.color || fb.colour} picture={homePictureUrl(c.path || cardPicture(c.cat))} />
									<span className="min-w-0">
										<span className={`block truncate text-[15px] ${c.on === false ? "text-muted" : ""}`}>{c.my?.trim() || fb.my}</span>
										<span className="block text-[13px] text-muted">
											{fb.en} · {count(c.cat)} {count(c.cat) === 1 ? "dish" : "dishes"}
										</span>
									</span>
								</button>
								<Switch on={c.on !== false} label={`Show ${fb.en}`} onChange={(on) => put({ cards: cards.map((x) => (x.cat === c.cat ? { ...x, on } : x)) })} />
							</>
						);
					}}
				</SortRows>
			</Group>

			<BannerSheet
				banner={banner}
				saving={save.isPending}
				onClose={() => setBanner(null)}
				onDelete={() => put({ banners: banners.filter((b) => b.id !== banner.id) }).then(() => setBanner(null), () => {})}
				onSave={(b) => put({ banners: banners.some((x) => x.id === b.id) ? banners.map((x) => (x.id === b.id ? b : x)) : [...banners, b] }).then(() => setBanner(null), () => {})}
			/>
			<CardSheet
				card={card}
				place={card?.place}
				fallback={card ? fallbackOf(card.cat) : { my: "", en: "", colour: "" }}
				sub={card ? `${count(card.cat)} မျိုး` : ""}
				defaultPicture={card ? homePictureUrl(cardPicture(card.cat)) : null}
				saving={save.isPending}
				onClose={() => setCard(null)}
				onSave={(saved) => {
					const c = { ...saved };
					delete c.place; // only the sheet needs it
					return put({ cards: cards.map((x) => (x.cat === c.cat ? c : x)) }).then(() => setCard(null), () => {});
				}}
			/>
		</div>
	);
};

export default AppHomePage;
