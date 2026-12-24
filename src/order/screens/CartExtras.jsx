import { useRef } from "react";
import { Icon } from "../components/Icon";
import { dishName } from "../logic";

// Extras above the cart button (approved mockup 2026-12-24-your-picks-cart-extras): one row that swipes, every card the same,
// faded at both edges, no scroll bar. A finger scrolls it natively; the drag here is for a mouse.
export function CartExtras({ t, lang, extras, onTap }) {
	const from = useRef(null); // {x, left} while the mouse is down
	const dragged = useRef(false);
	if (!extras.length) return null;
	return (
		<div
			className="xs"
			role="group"
			aria-label={t("extras")}
			onMouseDown={(e) => {
				from.current = { x: e.clientX, left: e.currentTarget.scrollLeft };
				dragged.current = false;
			}}
			onMouseMove={(e) => {
				if (!from.current) return;
				const d = e.clientX - from.current.x;
				if (Math.abs(d) > 5) dragged.current = true;
				if (dragged.current) e.currentTarget.scrollLeft = from.current.left - d;
			}}
			onMouseUp={() => (from.current = null)}
			onMouseLeave={() => (from.current = null)}
			onClickCapture={(e) => {
				if (!dragged.current) return;
				dragged.current = false;
				e.stopPropagation(); // the end of a drag is not a tap
			}}>
			{extras.map((e) => (
				<button key={e.id} type="button" className={`xc${e.count ? " on" : ""}`} disabled={e.full} onClick={() => onTap(e)}>
					<span>
						<b className="mm">{dishName(e.item, lang)}</b>
						<small className="num">฿{e.price}</small>
					</span>
					<span className="pl">
						<Icon name="plus" />
						{e.count > 0 && (
							<b className="cnt num" key={e.count}>
								{e.count}
							</b>
						)}
					</span>
				</button>
			))}
		</div>
	);
}
