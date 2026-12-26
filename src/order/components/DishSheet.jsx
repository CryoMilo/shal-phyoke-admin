import { useEffect, useMemo, useState } from "react";
import { Icon } from "./Icon";
import { addCap, cartLine, dishName, lineCap, sheetState, startPicks } from "../logic";

// Group titles in the customer's language (Damian, 2026-12-21): combo step labels are English in the POS.
function stepTitle(s, lang, t) {
	if (lang === "en") return s.label;
	const free = s.options.every((o) => Number(o.price) === 0);
	if (/curry/i.test(s.label)) return t("pick_curry");
	if (s.max > 1) return free ? t("sides_free", { n: s.max }) : t("pick_up_to", { n: s.max });
	return t("pick_one");
}

// The dish pop-up, no pictures: a group per step, the add-ons, a note; the button names the price.
// look: not taking orders, so parts and add-ons only, no note, count or Add (Damian, 2026-12-27).
// A menu group (2026-12-23) opens here too: pick one of its dishes first (nothing picked at first), then that dish's add-ons.
const NO_DISH = { price: 0, steps: [], extras: [] };
export function DishSheet({ item, cart, notes = [], lang, t, look = false, onAdd, onClose }) {
	const group = item.isGroup ? item : null;
	const [member, setMember] = useState(null);
	const dish = group ? member : item;
	const d = dish ?? NO_DISH;
	const initial = useMemo(() => startPicks(d), [d]);
	// Laid out like the POS combo sheet (Damian, 2026-12-22): every part in order, its name small, the dish under it;
	// a part with a choice shows its dishes as buttons.
	const parts = d.steps ?? [];
	const [steps, setSteps] = useState(initial);
	const [extras, setExtras] = useState([]);
	const [note, setNote] = useState("");
	const [qty, setQty] = useState(1);
	const cap = dish ? lineCap(dish, Object.values(steps).flat(), cart) : 0;
	// Another pick may have fewer left than the count already chosen.
	const count = Math.min(qty, Math.max(1, cap));
	const picks = { steps, extras, qty: count, note };
	const { missing, price } = sheetState(d, picks);
	// Another dish of the group: its own parts; keep only the add-ons it also has.
	const pickMember = (m) => {
		setMember(m);
		setSteps(startPicks(m));
		setExtras((e) => e.filter((id) => (m.extras ?? []).some((x) => x.id === id)));
	};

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
	const sameExtraPrice = d.extras.length > 0 && d.extras.every((x) => Number(x.price) === Number(d.extras[0].price));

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
							<div className="base num">{group ? <span className="mm">{t("from_price", { p: Number(item.price) })}</span> : `฿${Number(item.price)}`}</div>
						</div>
						<button className="x" onClick={onClose} aria-label={t("close")}>
							<Icon name="x" />
						</button>
					</div>
				</div>
				<div className="body">
					{group && (
						<section className="grp" aria-label={t("pick_one")}>
							<div className="part" role="radiogroup" aria-label={t("pick_one")}>
								<div className="plab">
									<span className="mmn">{t("pick_one")}</span>
									<em className={member ? "ok" : "need"}>{member ? t("done") : t("required")}</em>
								</div>
								<div className="chips">
									{group.members.map((m) => (
										<button
											key={m.id}
											className="chip"
											role="radio"
											aria-checked={member?.id === m.id}
											disabled={m.is_active === false || m.left === 0 || addCap(m, cart) < 1}
											onClick={() => pickMember(m)}>
											{member?.id === m.id && <Icon name="check" />}
											<span className="mmn">{dishName(m, lang)}</span>
											<span className="num">฿{Number(m.price)}</span>
										</button>
									))}
								</div>
								{!member && <div className="later mm">{t("addons_after")}</div>}
							</div>
						</section>
					)}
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
					{d.extras.length > 0 && (
						<section className="grp" role="group" aria-label={t("add_ons_title")}>
							<div className="gh">
								<b>{t("add_ons_title")}</b>
								<span>{t("optional")}</span>
								{sameExtraPrice && <em>{t("each", { p: Number(d.extras[0].price) })}</em>}
							</div>
							{d.extras.map((x) => (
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
					{!look && (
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
					)}
				</div>
				{!look && (
					<div className="ft">
						<div className="stepper">
							<button onClick={() => setQty(count - 1)} disabled={count <= 1} aria-label="−">
								<Icon name="minus" />
							</button>
							<b className="num" aria-live="polite">
								{count}
							</b>
							<button onClick={() => setQty(count + 1)} disabled={count >= cap} aria-label="+">
								<Icon name="plus" />
							</button>
						</div>
						<button className="cta" disabled={!dish || !!missing || cap < 1} onClick={() => onAdd(cartLine(dish, picks))}>
							{!dish ? (
								<span className="mm">{t("add")}</span>
							) : missing || cap < 1 ? (
								<span className="mm">{t("continue")}</span>
							) : (
								<>
									<span className="mm">{t("add")}</span>
									<span className="num">฿{price}</span>
								</>
							)}
						</button>
					</div>
				)}
			</div>
		</>
	);
}
