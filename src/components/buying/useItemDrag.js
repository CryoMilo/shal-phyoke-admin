import { useCallback, useEffect, useRef, useState } from "react";

const HOLD_MS = 350; // a finger holds before it drags, so scrolling still works
const SLOP = 6; // px a mouse moves before it drags, and a finger may drift during the hold
const EDGE = 70; // px from the top or bottom where a drag scrolls the page

const targetAt = (x, y) => {
	for (const el of document.elementsFromPoint(x, y)) {
		const id = el.closest?.("[data-drop]")?.dataset.drop;
		if (id) return id;
	}
	return null;
};

// Drags items onto anything with data-drop: onDrop(target, ids). start(event, ids) goes on pointer down.
// drag: { ids, x, y, over } while dragging. moved(): the click that ends a drag, which must not choose the item.
export const useItemDrag = ({ onDrop, scroll }) => {
	const [drag, setDrag] = useState(null);
	const st = useRef(null);
	const quietUntil = useRef(0);
	const latest = useRef();
	latest.current = { onDrop, scroll };

	const end = useCallback(() => {
		const s = st.current;
		if (!s) return;
		clearTimeout(s.timer);
		cancelAnimationFrame(s.raf);
		window.removeEventListener("pointermove", s.onMove);
		window.removeEventListener("pointerup", s.onUp);
		window.removeEventListener("pointercancel", end);
		document.body.style.userSelect = "";
		st.current = null;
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

	const start = (e, ids) => {
		if (e.button || st.current) return;
		quietUntil.current = 0; // a new press is a real tap
		const touch = e.pointerType === "touch";
		const s = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, dragging: false };
		const update = () => setDrag({ ids, x: s.x, y: s.y, over: targetAt(s.x, s.y) });
		const edgeScroll = () => {
			const past = s.y < EDGE ? s.y - EDGE : Math.max(0, s.y - window.innerHeight + EDGE);
			if (past && latest.current.scroll) {
				window.scrollBy(0, past / 5);
				update();
			}
			s.raf = requestAnimationFrame(edgeScroll);
		};
		const lift = () => {
			s.dragging = true;
			document.body.style.userSelect = "none";
			if (touch) navigator.vibrate?.(12);
			update();
			s.raf = requestAnimationFrame(edgeScroll);
		};
		s.onMove = (m) => {
			s.x = m.clientX;
			s.y = m.clientY;
			if (s.dragging) update();
			else if (Math.hypot(s.x - s.x0, s.y - s.y0) > SLOP) {
				if (touch) end();
				else lift();
			}
		};
		s.onUp = () => {
			if (s.dragging) {
				quietUntil.current = Date.now() + 300;
				const over = targetAt(s.x, s.y);
				if (over) latest.current.onDrop(over, ids);
			}
			end();
		};
		if (touch) s.timer = setTimeout(lift, HOLD_MS);
		st.current = s;
		window.addEventListener("pointermove", s.onMove);
		window.addEventListener("pointerup", s.onUp);
		window.addEventListener("pointercancel", end);
	};

	return { drag, start, moved: () => Date.now() < quietUntil.current };
};
