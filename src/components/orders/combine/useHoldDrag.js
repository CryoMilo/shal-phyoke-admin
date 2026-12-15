import { useCallback, useEffect, useRef, useState } from "react";

const HOLD_MS = 500;
const SLOP = 8; // px the finger may drift during the hold before it counts as a scroll
const EDGE = 72; // px from the top or bottom where a drag scrolls the page

// The card (other than the dragged one) under a point, by its data-combine-id.
const cardAt = (x, y, sourceId) => {
	for (const el of document.elementsFromPoint(x, y)) {
		const id = el.closest?.("[data-combine-id]")?.dataset.combineId;
		if (id && id !== sourceId) return id;
	}
	return null;
};

// Hold a card for half a second to lift it, drag it, let go on another card: onDrop(sourceId, targetId).
// A move before the hold ends is a scroll, and nothing happens. bind(id) goes on each card.
// holding: where the finger is during the hold (for the ring); drag: { id, dx, dy, overId } while lifted.
export const useHoldDrag = ({ enabled, onDrop }) => {
	const [holding, setHolding] = useState(null);
	const [drag, setDrag] = useState(null);
	const st = useRef(null);
	const suppressClickUntil = useRef(0);
	const onDropRef = useRef(onDrop);
	onDropRef.current = onDrop;

	const end = useCallback(() => {
		const s = st.current;
		if (!s) return;
		clearTimeout(s.timer);
		cancelAnimationFrame(s.raf);
		window.removeEventListener("pointermove", s.onMove);
		window.removeEventListener("pointerup", s.onUp);
		window.removeEventListener("pointercancel", end);
		st.current = null;
		setHolding(null);
		setDrag(null);
	}, []);

	// Registered for the page's life, so the browser knows before a touch starts that a drag may stop scrolling.
	useEffect(() => {
		const stopScroll = (e) => st.current?.dragging && e.cancelable && e.preventDefault();
		window.addEventListener("touchmove", stopScroll, { passive: false });
		return () => {
			window.removeEventListener("touchmove", stopScroll);
			end();
		};
	}, [end]);

	useEffect(() => {
		if (!enabled) end();
	}, [enabled, end]);

	const bind = (id) => {
		if (!enabled) return {};
		return {
			"data-combine-id": id,
			onPointerDown: (e) => {
				if (e.button !== 0 || st.current) return;
				const s = { id, x0: e.clientX, y0: e.clientY, sx0: window.scrollX, sy0: window.scrollY, x: e.clientX, y: e.clientY, dragging: false };
				const update = () =>
					setDrag({
						id,
						dx: s.x - s.x0 + window.scrollX - s.sx0,
						dy: s.y - s.y0 + window.scrollY - s.sy0,
						overId: cardAt(s.x, s.y, id),
					});
				const edgeScroll = () => {
					const speed = s.y < EDGE ? -(EDGE - s.y) / 6 : s.y > window.innerHeight - EDGE ? (s.y - window.innerHeight + EDGE) / 6 : 0;
					if (speed) {
						window.scrollBy(0, speed);
						update();
					}
					s.raf = requestAnimationFrame(edgeScroll);
				};
				s.onMove = (ev) => {
					s.x = ev.clientX;
					s.y = ev.clientY;
					if (s.dragging) update();
					else if (Math.hypot(s.x - s.x0, s.y - s.y0) > SLOP) end();
				};
				s.onUp = () => {
					if (s.dragging) {
						suppressClickUntil.current = Date.now() + 400;
						const over = cardAt(s.x, s.y, id);
						if (over) onDropRef.current(id, over);
					}
					end();
				};
				s.timer = setTimeout(() => {
					s.dragging = true;
					navigator.vibrate?.(12);
					setHolding(null);
					update();
					s.raf = requestAnimationFrame(edgeScroll);
				}, HOLD_MS);
				st.current = s;
				setHolding({ x: e.clientX, y: e.clientY });
				window.addEventListener("pointermove", s.onMove);
				window.addEventListener("pointerup", s.onUp);
				window.addEventListener("pointercancel", end);
			},
			// The click that ends a drag doesn't open the order.
			onClickCapture: (e) => {
				if (Date.now() < suppressClickUntil.current) e.stopPropagation();
			},
		};
	};

	return { bind, holding, drag };
};
