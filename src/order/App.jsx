import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { act, readHistory, readMark, readMenu, readState, uploadSlip } from "../api/orderPage";
import { useLang } from "./i18n";
import { cartExtras, cartLine, cartOver, dropOne, oldName, reorderLines, reopenAt, restoresCart, soldOutMarks, watches, bkkTime, categories, isOpen, partOf, remindIn, screenFor, toPageLines, visibleItems, resendOf } from "./logic";
import { Nav } from "./components/Nav";
import { DishSheet } from "./components/DishSheet";
import { CartBar, Category, Home } from "./screens/Menu";
import { Live } from "./screens/Live";
import { AboutPillow, Privacy } from "./screens/About";
import { AgainSheet, Orders } from "./screens/Orders";
import { AskCancel, SureCancel, Cart, Confirming, Coupons, Lapsed, Notice, Pay, Place, Placed, Request, RequestSheet, Waiting, Cancelled } from "./screens/Flow";

const POLL_MS = 3000;
const MARK_MS = 10_000;
// The coupon the cart holds: false, "stamp", or a given coupon's id; the page route takes { on, given }.
const couponBody = (c) => ({ on: c === "stamp", given: c && c !== "stamp" ? c : null });
const FRESH = { screen: "home", cat: null, cart: [], draftId: null, requestSent: false, browse: false, second: false, coupon: false, gone: [], goneSig: null, over: {}, live: null };

// What this visit knows, kept for a reload of the Messenger window (sessionStorage, per link).
function useLocal(token) {
	const key = `order:${token}`;
	const [local, set] = useState(() => {
		try {
			const saved = { ...FRESH, ...JSON.parse(sessionStorage.getItem(key) ?? "{}"), error: null };
			// A cart saved before given coupons held coupon: true for the stamp coupon.
			return saved.coupon === true ? { ...saved, coupon: "stamp" } : saved;
		} catch {
			return FRESH;
		}
	});
	useEffect(() => {
		try {
			const { error: _e, ...keep } = local;
			sessionStorage.setItem(key, JSON.stringify(keep));
		} catch {
			/* storage full or off: this visit only */
		}
	}, [key, local]);
	const patch = useCallback((p) => set((cur) => ({ ...cur, ...(typeof p === "function" ? p(cur) : p) })), []);
	return [local, patch];
}

// Pillow "typing" while the menu loads (approved mockup A, 2026-12-25).
const Loading = () => (
	<div className="pload" aria-busy="true">
		<div className="load">
			<div className="bub" aria-hidden="true">
				{[0, 1, 2].map((n) => (
					<i key={n} style={{ "--n": n }} />
				))}
			</div>
			<div className="dog">
				<img src="/pillow.webp" alt="Pillow" width="462" height="620" />
			</div>
		</div>
	</div>
);

export default function App({ token }) {
	const { lang, setLang, t } = useLang();
	const [menu, setMenu] = useState(undefined); // undefined: loading, null: expired
	const [state, setState] = useState(null);
	const [failed, setFailed] = useState(false);
	const [local, patch] = useLocal(token);
	const [sheet, setSheet] = useState(null);
	const [busy, setBusy] = useState(false);
	const [toast, setToast] = useState(null);
	const [history, setHistory] = useState([]);
	const [again, setAgain] = useState(null); // the past order waiting on Replace / Add to it
	const [now, setNow] = useState(() => new Date());

	useEffect(() => {
		document.documentElement.lang = lang;
	}, [lang]);
	useEffect(() => {
		if (!toast) return;
		const id = setTimeout(() => setToast(null), 3500);
		return () => clearTimeout(id);
	}, [toast]);

	const loadHistory = useCallback(() => readHistory(token).then((h) => setHistory(h ?? []), () => {}), [token]);
	const mark = useRef(null); // the customer's fingerprint the data on screen was read with
	const load = useCallback(async () => {
		// Asked before the reads: a change in between only costs one extra read.
		const asked = readMark(token).catch(() => null);
		try {
			const [m, s] = await Promise.all([readMenu(token), readState(token).catch((e) => (e.status === 401 ? null : Promise.reject(e)))]);
			setMenu(m && s ? m : null);
			setState(s);
			setFailed(false);
			// My orders is extra: a failed read only hides the clock.
			loadHistory();
			mark.current = await asked;
		} catch {
			setFailed(true);
		}
	}, [token, loadHistory]);
	useEffect(() => {
		load();
	}, [load]);

	const screen = menu === undefined ? "loading" : screenFor(state, menu, local, now);

	// The page has moved under the top bar: the shadow goes under the category tabs once they stick to it, else under the bar.
	const [shade, setShade] = useState("");
	useEffect(() => {
		const look = () => {
			const tabs = document.querySelector(".tabs");
			if (tabs) setShade(tabs.getBoundingClientRect().top <= 62 && window.scrollY > 0 ? " shade-tabs" : "");
			else setShade(window.scrollY > 0 ? " shade-nav" : "");
		};
		look();
		window.addEventListener("scroll", look, { passive: true });
		return () => window.removeEventListener("scroll", look);
	}, [screen]);

	// The shop merged this customer or gave a coupon: Your Picks, coupons, name and saved place show by themselves (Damian, 2026-12-26).
	// A tiny question every 10 s while the app is on screen; the data is read again only when the answer differs.
	const loaded = !!menu;
	useEffect(() => {
		if (!loaded) return;
		const ask = async () => {
			if (document.visibilityState !== "visible") return;
			try {
				const next = await readMark(token);
				if (!next || next === mark.current) return;
				const [m, s] = await Promise.all([readMenu(token), readState(token)]);
				if (!m || !s) return;
				setMenu(m);
				setState(s);
				loadHistory();
				mark.current = next;
			} catch {
				/* the next one tries again */
			}
		};
		const id = setInterval(ask, MARK_MS);
		document.addEventListener("visibilitychange", ask);
		return () => {
			clearInterval(id);
			document.removeEventListener("visibilitychange", ask);
		};
	}, [loaded, token, loadHistory]);

	// Ongoing orders move on their own: read the history again on Home and My orders, and on coming back to the window.
	// shortcut: the count is read on open and return, not live; poll if customers leave Home open while waiting.
	const showsOngoing = screen === "home" || screen === "orders";
	useEffect(() => {
		if (!showsOngoing) return;
		loadHistory();
		const onVisible = () => document.visibilityState === "visible" && loadHistory();
		document.addEventListener("visibilitychange", onVisible);
		return () => document.removeEventListener("visibilitychange", onVisible);
	}, [showsOngoing, screen, loadHistory]);

	// While the shop is answering, read again every 3 s, and when the customer comes back to the window.
	// Waiting on the shop (approval, or the slip check once the note is sent): the customer may browse and fill a second cart.
	const shopStep = state?.draft?.source === "page" ? state.draft.status : null;
	const checking = shopStep === "approval_wait" || (shopStep === "slip_wait" && local.requestSent);
	const watching = watches(screen, state);
	useEffect(() => {
		if (!watching) return;
		const tick = async () => {
			setNow(new Date());
			try {
				setState(await readState(token));
			} catch {
				/* the next tick tries again */
			}
		};
		const id = setInterval(tick, POLL_MS);
		const onVisible = () => document.visibilityState === "visible" && tick();
		document.addEventListener("visibilitychange", onVisible);
		return () => {
			clearInterval(id);
			document.removeEventListener("visibilitychange", onVisible);
		};
	}, [watching, token]);

	// Coming back to an order already started on the page: its lines are the cart.
	const d = state?.draft?.source === "page" ? state.draft : null;
	const cartOf = (s) =>
		s.draft.items.map((i, n) => ({ key: `${i.menu_item_id}:r${n}`, menu_item_id: i.menu_item_id, quantity: i.quantity, note: i.note, extras: i.extras ?? [], choices: i.choices ?? [], unit: Number(s.quote?.lines?.[n]?.unit_price ?? i.price ?? 0) }));
	useEffect(() => {
		if (!restoresCart(d, { cart: local.cart, draftId: local.draftId })) return;
		patch({ draftId: d.id, coupon: d.given_coupon ?? (d.coupon ? "stamp" : false), cart: cartOf(state) });
	}, [d, state, local.cart, local.draftId, patch]);

	// The shop marked lines sold out: show them on the cart, struck through.
	const marks = soldOutMarks(d, local);
	useEffect(() => {
		if (!marks) return;
		patch({ screen: "cart", ...marks });
		// The fresh menu says how many of the rest are left.
		readMenu(token).then((m) => {
			if (!m) return;
			setMenu(m);
			patch((cur) => ({ over: cartOver(cur.cart.filter((l) => !cur.gone.includes(l.key)), Object.fromEntries(m.items.map((i) => [i.id, i]))) }));
		}, () => {});
	}, [marks?.goneSig, token, patch]); // eslint-disable-line react-hooks/exhaustive-deps -- one run per sold-out answer

	// Food runs out and cooks while the customer chooses: the list and the cart read the menu again each minute.
	const choosing = screen === "category" || screen === "cart";
	useEffect(() => {
		if (!choosing) return;
		const read = () => readMenu(token).then((m) => m && setMenu(m), () => {});
		read();
		const id = setInterval(read, 60_000);
		return () => clearInterval(id);
	}, [choosing, token]);

	const part = partOf(bkkTime(now));
	const items = useMemo(() => (menu ? visibleItems(menu, part) : []), [menu, part]);
	const byId = useMemo(() => Object.fromEntries((menu?.items ?? []).map((i) => [i.id, i])), [menu]);
	const cats = useMemo(() => categories(items), [items]);
	const popular = useMemo(() => (menu?.popular ?? []).map((id) => items.find((i) => i.id === id)).filter(Boolean), [menu, items]);
	// Your Picks: at most 8 of the customer's frequent dishes that are on the menu right now.
	const picks = useMemo(() => (menu?.picks ?? []).map((id) => items.find((i) => i.id === id)).filter(Boolean).slice(0, 8), [menu, items]);
	const extras = useMemo(() => cartExtras(local.cart, items, menu?.cart_extras, local.gone), [local.cart, local.gone, items, menu]);
	const open = menu ? isOpen(menu, now) : false;
	// Browsing while the payment is checked fills a second cart (Damian, 2026-12-21); browsing when closed is look only.
	const canOrder = open && (!local.browse || checking);
	const food = local.cart.filter((l) => !local.gone.includes(l.key)).reduce((s, l) => s + l.unit * l.quantity, 0);

	// After Placed or Cancelled: back to the menu with the cart to keep (a second order, or the cancelled one to retry).
	const nextOrder = (cart) => {
		patch({ ...FRESH, cart, screen: cart.length ? "cart" : "home" });
		window.scrollTo(0, 0);
	};
	// An ongoing order: the status link's page inside the app. `from` is where Back goes.
	const openLive = (o, from, extra = {}) => go("live", { ...extra, screen: "live", live: { token: o.track_token, order_number: o.order_number, fulfilment: o.fulfilment, from } });
	// Order again: the past order's dishes at today's prices, then the cart; say what was left out.
	const orderAgain = (o, keep) => {
		setAgain(null);
		const base = keep ? local.cart : [];
		const { lines, left, dropped } = reorderLines(o.lines, items, base);
		const names = (ls) => [...new Set(ls.map((l) => oldName(l, byId, lang)))].join(", ");
		setToast([left.length && t("again_left", { names: names(left) }), dropped.length && t("again_dropped", { names: dropped.join(", ") })].filter(Boolean).join(" · ") || null);
		if (!lines.length) return setToast(t("again_none"));
		go("cart", { cart: [...base, ...lines], coupon: keep ? local.coupon : false, gone: keep ? local.gone : [], over: keep ? local.over : {} });
	};
	const go = (screenName, extra = {}) => {
		patch({ screen: screenName, ...extra });
		window.scrollTo(0, 0);
	};
	const fail = (e) => {
		if (e?.status === 401) return setMenu(null);
		if (e?.body?.code === "in_chat") return patch({ error: "in_chat" });
		// Refused after hours or with Pillow off: say so and reload the menu, which then shows Closed.
		if (e?.body?.code === "closed" || e?.body?.code === "paused") {
			readMenu(token).then((m) => m && setMenu(m));
			return setToast(t(e.body.code));
		}
		setToast(t(e?.body?.code === "slow" ? "slow" : "error"));
	};
	const run = async (fn) => {
		setBusy(true);
		try {
			await fn();
		} catch (e) {
			fail(e);
		} finally {
			setBusy(false);
		}
	};

	const addLine = (line) => {
		patch((cur) => {
			// The same plain dish again: one line with a bigger count, but never onto a line marked sold out.
			const same = !line.extras.length && !line.choices.length && !line.note && cur.cart.find((l) => !cur.gone.includes(l.key) && l.menu_item_id === line.menu_item_id && !l.extras.length && !l.choices.length && !l.note);
			return { cart: same ? cur.cart.map((l) => (l === same ? { ...l, quantity: l.quantity + line.quantity } : l)) : [...cur.cart, line] };
		});
		setSheet(null);
	};
	const pick = (item) => {
		if (item.isGroup) return setSheet(item);
		const plain = !item.extras.length && !item.steps.length && !item.requires_addon;
		if (plain) return addLine(cartLine(item, {}));
		setSheet(item);
	};

	const drop = (item) => patch((cur) => ({ cart: dropOne(cur.cart, item.id) }));

	const resend = resendOf(state?.draft);
	// The shop sent it back and nothing is changed yet.
	const sameCart = (ls) => JSON.stringify(ls.map((l) => [l.menu_item_id, l.quantity]));
	const sentBack = !!resend && sameCart(local.cart) === sameCart(state.draft.items);
	const showOver = (e) => {
		patch({ over: Object.fromEntries(e.body.over.map((o) => [local.cart[o.index]?.key, o.max])) });
		readMenu(token).then((m) => m && setMenu(m), () => {});
	};
	const continueCart = () =>
		run(async () => {
			patch({ over: {} });
			try {
				let s = await act("cart", token, { lines: toPageLines(local.cart) });
				if ((s.draft?.given_coupon ?? (s.draft?.coupon ? "stamp" : false)) !== local.coupon) s = await act("coupon", token, couponBody(local.coupon));
				setState(s);
				go("place", { draftId: s.draft?.id ?? null, gone: [] });
			} catch (e) {
				if (e?.body?.code === "over") return showOver(e);
				if (e?.body?.code === "no_coupon") return patch({ coupon: false });
				// The 2-order cap: read the state again so the cart shows why it waits.
				if (e?.body?.code === "first_waiting" || e?.body?.code === "two_open") return setState(await readState(token));
				if (e?.body?.code === "bad_line") readMenu(token).then((m) => m && setMenu(m));
				throw e;
			}
		});
	// Sent back by the stock count: the fixed cart goes again with the same details, straight to the wait (mockup section 4).
	const resendCart = () =>
		run(async () => {
			patch({ over: {} });
			try {
				let s = await act("cart", token, { lines: toPageLines(local.cart) });
				if ((s.draft?.given_coupon ?? (s.draft?.coupon ? "stamp" : false)) !== local.coupon) s = await act("coupon", token, couponBody(local.coupon));
				const { fulfilment, address, phone, name } = resend;
				s = await act("place", token, { fulfilment, address, phone, name });
				setState(s);
				go("waiting", { draftId: s.draft?.id ?? null, gone: [], browse: false });
			} catch (e) {
				if (e?.body?.code === "over") return showOver(e);
				if (e?.body?.code === "no_coupon") return patch({ coupon: false });
				// Anything the address step would ask again (phone, building, paused): read the state and stay on the cart.
				if (["stock", "phone", "address", "building", "paused", "first_waiting", "two_open"].includes(e?.body?.code)) return setState(await readState(token));
				if (e?.body?.code === "bad_line") readMenu(token).then((m) => m && setMenu(m));
				throw e;
			}
		});
	const place = (body) =>
		run(async () => {
			try {
				setState(await act("place", token, body));
			} catch (e) {
				if (e?.body?.code === "over") {
					showOver(e);
					return go("cart");
				}
				if (e?.body?.code === "stock") return setState(await readState(token));
				throw e;
			}
		});

	// Step out of a wait to the menu: a second cart starts empty.
	const browseWhile = () => go("home", { browse: true, second: true, cart: [], coupon: false, gone: [], over: {} });
	// The customer's own Cancel (Pay, or the 10-minute question): back to the menu with the cart to retry.
	const [sure, setSure] = useState(false);
	const [noting, setNoting] = useState(false); // the special request sheet over the wait
	const cancelOwn = () =>
		run(async () => {
			setSure(false);
			setState(await act("cancel", token));
			nextOrder(local.cart);
		});
	const asking = (screen === "waiting" || screen === "confirming") && d?.ask_cancel && !d?.extended;

	if (screen === "loading") return failed ? <Notice t={t} kind="error" onRetry={load} /> : <Loading />;
	const back = {
		category: () => go("home"),
		cart: () => go(local.cat ? "category" : "home"),
		place: () => go("cart"),
		coupons: () => go("home"),
		orders: () => go("home"),
		about: () => go("home"),
		privacy: () => go("home"),
		live: () => go(local.live.from),
	}[screen];
	const navProps = { t, lang, setLang, onBack: back, onCoupons: () => go("coupons"), coupons: (state?.stamps?.coupons ?? 0) + (state?.given?.length ?? 0), onHistory: history.length && screen === "home" ? () => go("orders") : undefined, ongoing: history.filter((o) => o.track_token).length };

	let body;
	if (screen === "expired" || screen === "in_chat" || screen === "closed" || screen === "paused")
		body = <Notice t={t} kind={screen} reopen={reopenAt(menu?.pause)} onBrowse={() => patch({ browse: true, screen: "home" })} />;
	else if (screen === "home")
		body = <Home t={t} lang={lang} items={items} cats={cats} picks={picks} stamps={state?.stamps} open={open} part={part} browse={local.browse && !open} home={menu?.home} onCategory={(c) => go("category", { cat: c })} onCoupons={() => go("coupons")} onAbout={() => go("about")} onPrivacy={() => go("privacy")} />;
	else if (screen === "about") body = <AboutPillow t={t} />;
	else if (screen === "privacy") body = <Privacy t={t} lang={lang} />;
	else if (screen === "category")
		body = <Category t={t} lang={lang} cat={local.cat ?? cats[0]} cats={cats} items={items} popular={popular} picks={picks} cart={local.cart} canOrder={canOrder} onCategory={(c) => patch({ cat: c })} onPick={pick} onDrop={drop} />;
	else if (screen === "coupons") body = <Coupons t={t} stamps={state?.stamps} given={state?.given ?? []} />;
	else if (screen === "orders") body = <Orders t={t} lang={lang} history={history} items={items} byId={byId} canOrder={canOrder} onAgain={(o) => (local.cart.length ? setAgain(o) : orderAgain(o, false))} onOpen={(o) => openLive(o, "orders")} onEnded={loadHistory} />;
	else if (screen === "live") body = <Live t={t} lang={lang} order={local.live} />;
	else if (screen === "cart")
		body = (
			<Cart
				t={t}
				lang={lang}
				cart={local.cart}
				byId={byId}
				gone={local.gone}
				over={local.over}
				stamps={state?.stamps}
				given={state?.given ?? []}
				resend={resend}
				sentBack={sentBack}
				extras={extras}
				onExtra={(e) => pick(e.item)}
				onResend={resendCart}
				coupon={local.coupon}
				busy={busy}
				onCoupon={(on) => patch({ coupon: on })}
				onRemove={(k) => patch((cur) => ({ cart: cur.cart.filter((l) => l.key !== k), gone: cur.gone.filter((g) => g !== k), over: { ...cur.over, [k]: undefined } }))}
				onSetQty={(k, n) => patch((cur) => ({ cart: cur.cart.map((l) => (l.key === k ? { ...l, quantity: n } : l)), over: { ...cur.over, [k]: undefined } }))}
				block={state?.block ?? null}
				onContinue={continueCart}
			/>
		);
	else if (screen === "place") body = <Place t={t} state={state} menu={menu} food={food} busy={busy} onPlace={place} />;
	else if (screen === "waiting")
		body = (
			<Waiting
				t={t}
				lang={lang}
				state={state}
				now={now}
				busy={busy}
				requestSent={local.requestSent || !!state?.draft?.notes}
				canRemind={remindIn(state.draft, now) === 0}
				onRemind={() =>
					run(async () => {
						setState(await act("remind", token));
						setToast(t("reminded"));
					})
				}
				onCancel={() => setSure(true)}
				onBrowse={browseWhile}
				onRequest={() => setNoting(true)}
			/>
		);
	else if (screen === "confirming")
		body = (
			<Confirming
				t={t}
				busy={busy}
				canRemind={remindIn(state.draft, now) === 0}
				onBrowse={browseWhile}
				onRemind={() =>
					run(async () => {
						setState(await act("remind", token));
						setToast(t("reminded"));
					})
				}
			/>
		);
	else if (screen === "pay")
		body = (
			<Pay
				t={t}
				lang={lang}
				state={state}
				now={now}
				busy={busy}
				onSlip={(file, pay) =>
					run(async () => {
						try {
							setState(await uploadSlip(token, file, pay));
							window.scrollTo(0, 0);
						} catch (e) {
							if (e?.body?.code === "file") return setToast(t("upload_bad"));
							throw e;
						}
					})
				}
				onKpay={() => run(async () => setState(await act("kpay", token)))}
				onCancel={() => setSure(true)}
			/>
		);
	else if (screen === "request")
		body = (
			<Request
				t={t}
				lang={lang}
				state={state}
				busy={busy}
				sendLabel={state?.draft?.status === "approval_wait" ? t("send_request") : undefined}
				onSend={(notes) =>
					run(async () => {
						// Already placed before the note came: the order goes ahead, the note just can't join it.
						const next = await act("notes", token, notes).catch((e) => (e?.body?.code === "step" ? readState(token) : Promise.reject(e)));
						setState(next);
						go(local.screen, { requestSent: true });
					})
				}
			/>
		);
	else if (screen === "placed") body = <Placed t={t} lang={lang} state={state} onTrack={() => openLive(state.draft, "home", { ...FRESH, cart: local.second ? local.cart : [] })} onMenu={() => nextOrder(local.second ? local.cart : [])} />;
	else if (screen === "cancelled") body = <Cancelled t={t} reason={state?.draft?.cancel_reason ?? null} byClock={state?.draft?.cancelled_by === "Pillow"} onMenu={() => nextOrder(local.cart)} />;
	else if (screen === "lapsed") body = <Lapsed t={t} onMenu={() => nextOrder(local.cart)} />;
	else body = <Notice t={t} kind="error" onRetry={load} />;

	const menuScreen = screen === "home" || screen === "category";
	return (
		<div className={`app${screen === "placed" ? " full" : ""}${shade}`}>
			{screen !== "placed" && <Nav {...navProps} />}
			{checking && screen !== "confirming" && screen !== "waiting" && (
				<button className="checking mm" onClick={() => patch({ browse: false })}>
					<span className="spin" />
					{t(shopStep === "approval_wait" ? "waiting_bar" : "checking_bar")}
				</button>
			)}
			{body}
			{menuScreen && canOrder && <CartBar t={t} cart={local.cart} onOpen={() => go("cart")} />}
			{sheet && <DishSheet item={sheet} cart={local.cart} notes={state?.dish_notes?.[sheet.id] ?? []} lang={lang} t={t} onAdd={addLine} onClose={() => setSheet(null)} />}
			{sure && !asking && (screen === "waiting" || screen === "pay") && <SureCancel t={t} busy={busy} onCancel={cancelOwn} onKeep={() => setSure(false)} />}
			{noting && !asking && screen === "waiting" && (
				<RequestSheet
					t={t}
					lang={lang}
					state={state}
					busy={busy}
					onClose={() => setNoting(false)}
					onSend={(notes) =>
						run(async () => {
							setState(await act("notes", token, notes).catch((e) => (e?.body?.code === "step" ? readState(token) : Promise.reject(e))));
							setNoting(false);
							patch({ requestSent: true });
						})
					}
				/>
			)}
			{again && screen === "orders" && <AgainSheet t={t} count={local.cart.length} order={again} onReplace={() => orderAgain(again, false)} onAdd={() => orderAgain(again, true)} onClose={() => setAgain(null)} />}
			{asking && <AskCancel t={t} busy={busy} onCancel={cancelOwn} onWait={() => run(async () => setState(await act("extend", token)))} />}
			{toast && (
				<div className="toast mm" role="status">
					{toast}
				</div>
			)}
		</div>
	);
}
