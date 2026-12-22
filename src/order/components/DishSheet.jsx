import { useEffect, useMemo, useState } from "react";
import { Icon } from "./Icon";
import { addCap, cartLine, dishName, sheetState, startPicks } from "../logic";

// Group titles in the customer's language (Damian, 2026-12-21): combo step labels are English in the POS.
function stepTitle(s, lang, t) {
	if (lang === "en") return s.label;
	const free = s.options.every((o) => Number(o.price) === 0);
	if (/curry/i.test(s.label)) return t("pick_curry");
	if (s.max > 1) return free ? t("sides_free", { n: s.max }) : t("pick_up_to", { n: s.max });
	return t("pick_one");
}

// The dish pop-up, no pictures: a group per step, the add-ons, a note; the button names the price.
export function DishSheet({ item, cart, notes = [], lang, t, onAdd, onClose }) {
	const initial = useMemo(() => startPicks(item), [item]);
	// Laid out like the POS combo sheet (Damian, 2026-12-22): every part in order, its name small, the dish under it;
	// a part with a choice shows its dishes as buttons.
	const parts = item.steps ?? [];
	const [steps, setSteps] = useState(initial);
	const [extras, setExtras] = useState([]);
	const [note, setNote] = useState("");
	const [qty, setQty] = useState(1);
	const cap = addCap(item, cart);
	const picks = { steps, extras, qty, note };
	const { missing, price } = sheetState(item, picks);

	useEffect(() => {
		const esc = (e) => e.key === "Escape" && onClose();
		document.addEventListener("keydown", esc);
		document.body.style.overflow = "hidden";
		return () => {
			document.removeEventListener("keydown", esc);
			document.body.style.overflow = "";
		};
	}, [onClose]);

	const pick = (s, id) =>
		setSteps((cur) => {
			const on = cur[s.id] ?? [];
			if (s.max === 1) return { ...cur, [s.id]: [id] };
			if (on.includes(id)) return { ...cur, [s.id]: on.filter((x) => x !== id) };
			return on.length < s.max ? { ...cur, [s.id]: [...on, id] } : cur;
		});
	const sameExtraPrice = item.extras.length > 0 && item.extras.every((x) => Number(x.price) === Number(item.extras[0].price));

	return (
		<>
			<div className="dim" onClick={onClose} />
			<div className="sh2" role="dialog" aria-modal="true" aria-labelledby="dish-title">
				<div className="hd">
					<div className="grab" />
					<div className="r1">
						<div>
							<h2 id="dish-title" className="mm">
								{dishName(item, lang)}
							</h2>
							<div className="base num">฿{Number(item.price)}</div>
						</div>
						<button className="x" onClick={onClose} aria-label={t("close")}>
							<Icon name="x" />
						</button>
					</div>
				</div>
				<div className="body">
					{parts.length > 0 && (
						<section className="grp" aria-label={t("includes")}>
							{parts.map((s) => {
								const fixed = s.options.length === 1;
								const on = steps[s.id] ?? [];
								const need = !fixed && s.min > 0 && on.length < s.min;
								return (
									<div className="part" key={s.id} role={fixed ? undefined : s.max === 1 ? "radiogroup" : "group"} aria-label={fixed ? undefined : s.label}>
										<div className="plab">
											<span className="mmn">{fixed ? s.label : `${s.label} · ${lang === "en" ? `pick ${s.max}` : stepTitle(s, lang, t)}`}</span>
											{!fixed && <em className={need ? "need" : "ok"}>{need ? t("required") : t("done")}</em>}
										</div>
										{fixed ? (
											<div className={`pdish${s.options[0].available === false ? " off" : ""}`}>
												<span className="mmn">{dishName(s.options[0], lang)}</span>
												{s.options[0].available === false ? <span className="r mm">{t("sold_out")}</span> : Number(s.options[0].price) > 0 && <span className="r num">+฿{Number(s.options[0].price)}</span>}
											</div>
										) : (
											<div className="chips">
												{s.options.map((o) => (
													<button
														key={o.id}
														className="chip"
														role={s.max === 1 ? "radio" : "checkbox"}
														aria-checked={on.includes(o.id)}
														disabled={o.available === false}
														onClick={() => pick(s, o.id)}>
														{on.includes(o.id) && <Icon name="check" />}
														<span className="mmn">{dishName(o, lang)}</span>
														{Number(o.price) > 0 && <span className="num">+฿{Number(o.price)}</span>}
													</button>
												))}
											</div>
										)}
									</div>
								);
							})}
						</section>
					)}
					{item.extras.length > 0 && (
						<section className="grp" role="group" aria-label={t("add_ons_title")}>
							<div className="gh">
								<b>{t("add_ons_title")}</b>
								<span>{t("optional")}</span>
								{sameExtraPrice && <em>{t("each", { p: Number(item.extras[0].price) })}</em>}
							</div>
							{item.extras.map((x) => (
								<button
									key={x.id}
									className="ch"
									role="checkbox"
									aria-checked={extras.includes(x.id)}
									onClick={() => setExtras((e) => (e.includes(x.id) ? e.filter((y) => y !== x.id) : [...e, x.id]))}>
									<span className="box" />
									<span className="mmn">{dishName(x, lang)}</span>
									<span className="r num">+฿{Number(x.price)}</span>
								</button>
							))}
						</section>
					)}
					<section className="grp">
						<div className="gh">
							<b>{t("note_title")}</b>
							<span>{t("for_kitchen")}</span>
							<em>{t("optional")}</em>
						</div>
						<label className="notein">
							<Icon name="pen" />
							<textarea value={note} maxLength={200} rows={2} placeholder={t("note_ph")} onChange={(e) => setNote(e.target.value)} aria-label={t("note_title")} />
						</label>
						{/* Only this customer's own notes from past orders (Damian: no shop quick notes). */}
						{notes.length > 0 && (
							<div className="chips" style={{ margin: "0 0 10px" }}>
								{notes.map((x) => (
									<button key={x} className="mm" aria-pressed={note === x} onClick={() => setNote((cur) => (cur === x ? "" : x))}>
										{x}
									</button>
								))}
							</div>
						)}
					</section>
				</div>
				<div className="ft">
					<div className="stepper">
						<button onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="−">
							<Icon name="minus" />
						</button>
						<b className="num" aria-live="polite">
							{qty}
						</b>
						<button onClick={() => setQty((q) => q + 1)} disabled={qty >= cap} aria-label="+">
							<Icon name="plus" />
						</button>
					</div>
					<button className="cta" disabled={!!missing || cap < 1} onClick={() => onAdd(cartLine(item, picks))}>
						{missing || cap < 1 ? (
							<span className="mm">{t("continue")}</span>
						) : (
							<>
								<span className="mm">{t("add")}</span>
								<span className="num">฿{price}</span>
							</>
						)}
					</button>
				</div>
			</div>
		</>
	);
}
