import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, CircleAlert, Clock, Download, Laptop, Loader2, Printer, RotateCw, Undo2, Volume2, X } from "lucide-react";
import { useShellHeader } from "../../components/shell/useShellHeader";
import { useCancelSavedUpdate, useDeviceCommand, useDeviceVolume, useShopDevice } from "../../queries/shopDevice";
import { Group, IconTile, Row } from "../../components/settings/parts";
import { CODE_NOTES, deviceProblem, savedResult, since } from "../../components/settings/shopDevice";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { Sheet } from "../../components/ui/Sheet";
import { showToast } from "../../utils/toastUtils";

const side = "h-11 min-w-28 flex-none gap-1.5 text-[15px] disabled:opacity-40";
const Spin = () => <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />;
const Dot = ({ on }) => <span aria-hidden className={`size-2.5 flex-none rounded-full ${on ? "bg-success" : "bg-error/70"}`} />;
const Bad = ({ children }) => <span className="text-error-content">{children}</span>;

const STATES = { played: [Check, "Played"], failed: [X, "Didn’t play"], waiting: [Clock, "Waiting"] };

// Sends a test and shows the laptop's own answer.
const Test = ({ command, label, busy, done, disabled }) => {
	const send = useDeviceCommand();
	const [state, setState] = useState("idle");
	const timer = useRef();
	const gone = useRef(false);
	useEffect(() => {
		gone.current = false;
		return () => {
			gone.current = true;
			clearTimeout(timer.current);
		};
	}, []);
	const go = async () => {
		clearTimeout(timer.current);
		setState("busy");
		const { ok } = await send(command);
		if (gone.current) return;
		setState(ok ? "done" : "bad");
		timer.current = setTimeout(() => setState("idle"), 2500);
	};
	return (
		<Button size="sm" variant="secondary" disabled={disabled || state === "busy"} onClick={go} className={side}>
			{state === "busy" && <Spin />}
			{state === "done" && <Check className="size-4" aria-hidden />}
			{{ idle: label, busy, done, bad: "Didn’t work" }[state]}
		</Button>
	);
};

const Volume = ({ saved, disabled }) => {
	const save = useDeviceVolume();
	const [draft, setDraft] = useState(null);
	const timer = useRef();
	const value = draft ?? saved;
	const change = (v) => {
		setDraft(v);
		clearTimeout(timer.current);
		// The shared mutation error toast says what failed; the bar then goes back to what is saved.
		timer.current = setTimeout(() => save.mutateAsync(v).catch(() => setDraft(null)), 400);
	};
	return (
		<div className="border-t border-base-200 px-4 pb-1 pt-3">
			<label htmlFor="volume" className="flex items-baseline justify-between text-[15px]">
				Volume<span className="tabular-nums text-muted">{value}%</span>
			</label>
			<input id="volume" type="range" min="0" max="100" step="5" value={value} disabled={disabled} onChange={(e) => change(Number(e.target.value))} style={{ "--v": `${value}%` }} className="volume-range mt-1 h-11 w-full disabled:opacity-40" />
		</div>
	);
};

// The buttons that ask first.
const ASKS = {
	update: { title: "Update now?", yes: "Update", busy: "Updating", bad: "The update didn’t finish", wait: 300_000 },
	restart: { title: "Restart the print programs?", yes: "Restart", busy: "Restarting", bad: "The print programs didn’t restart", wait: 60_000 },
	update_code: { title: "Update the print programs?", yes: "Update", busy: "Updating the print programs", bad: "The update didn’t finish", wait: 240_000, code: true },
	back_code: { title: "Go back to the version before?", yes: "Go back", busy: "Going back", bad: "Going back didn’t work", wait: 240_000, code: true },
};

const Page = ({ device: d }) => {
	const send = useDeviceCommand();
	const cancel = useCancelSavedUpdate();
	const [ask, setAsk] = useState(null);
	const [work, setWork] = useState(null);
	const problem = deviceProblem(d);
	const off = !d.online;
	const dead = off || !!work;
	const waiting = ["pending", "printing"].includes(d.saved?.status);
	const result = savedResult(d.saved);
	const last = d.sounds.find((s) => s.state !== "waiting");

	const run = async () => {
		const kind = ask;
		setAsk(null);
		setWork(kind);
		const { code, wait, bad } = ASKS[kind];
		// A restart is finished when the programs have started again after the press. A saved update isn't waited for.
		const { ok, note } = await send(kind, code ? (v) => v.command?.status === "done" || v.command?.saved : (v) => new Date(v.started_at) > new Date(v.command.created_at), wait);
		setWork(null);
		if (!ok) showToast.error(CODE_NOTES[note] ?? bad);
		else if (kind === "restart") showToast.success("Restarted");
		else if (note) showToast.success(CODE_NOTES[note]);
	};

	return (
		<>
			{problem && !work && (
				<div role="status" className={`mb-4 flex gap-3 rounded-xl px-4 py-3.5 ${problem.kind === "new" ? "bg-base-100 shadow-card" : "bg-error/12 text-error-content"}`}>
					<CircleAlert className="mt-0.5 size-5 flex-none" aria-hidden />
					<p className="text-[15px] leading-snug">
						<b className="block font-semibold">{problem.title}</b>
						<span className="mt-0.5 block">{problem.text}</span>
					</p>
				</div>
			)}
			{d.seen_at && (
				<div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
					<div>
						<section className="flex min-h-[76px] items-center gap-3.5 rounded-xl bg-base-100 px-4 py-3 shadow-card">
							<span className="grid size-11 flex-none place-items-center rounded-field bg-base-200">
								<Laptop className="size-6" aria-hidden />
							</span>
							<span className="min-w-0 flex-1">
								<b className="block text-[17px] font-semibold">Shop laptop</b>
								<span className="flex items-center gap-2 text-[15px] text-muted">
									{work ? <Spin /> : <Dot on={!off} />}
									{work ? ASKS[work].busy : off ? "Offline" : "Online"}
								</span>
							</span>
						</section>
						<Group title="Check it works">
							<Row
								lead={<IconTile icon={Printer} />}
								title="Printer"
								sub={off ? "Unknown while offline" : d.printer_ok ? "Connected · 80 mm" : <Bad>Not connected</Bad>}
								end={<Test command="test_print" label="Test print" busy="Printing" done="Printed" disabled={dead || !d.running || !d.printer_ok} />}
							/>
							<Row
								lead={<IconTile icon={Volume2} />}
								title="Speaker"
								sub={off ? "Unknown while offline" : !last ? "No sounds yet" : last.state === "failed" ? <Bad>Didn’t play at {since(last.at)}</Bad> : `Last played ${since(last.at)}`}
								end={<Test command="test_sound" label="Test sound" busy="Playing" done="Played" disabled={dead || !d.running} />}
							/>
							<Volume saved={d.volume} disabled={dead} />
						</Group>
						<Group title="App on the laptop">
							{d.ready_version ? (
								<Row
									lead={<IconTile icon={Download} />}
									title={`Version ${d.ready_version} is ready`}
									sub="Installs tonight"
									end={
										<Button size="sm" disabled={dead} onClick={() => setAsk("update")} className={side}>
											Update now
										</Button>
									}
								/>
							) : (
								<Row lead={<IconTile icon={Download} />} title={`Version ${d.version}`} sub="Up to date" />
							)}
						</Group>
						<Group title="Print programs">
							<Row
								lead={<IconTile icon={RotateCw} />}
								title="Restart"
								sub="If printing or sounds stop"
								end={
									<Button size="sm" variant="secondary" disabled={dead} onClick={() => setAsk("restart")} className={side}>
										Restart
									</Button>
								}
							/>
							{d.code_at && (
								<>
									{waiting ? (
										<Row
											lead={<IconTile icon={Clock} />}
											title="Update saved"
											sub={off ? "When the laptop turns on" : "Updating now"}
											end={
												d.saved.status === "pending" && (
													<Button size="sm" variant="danger" disabled={cancel.isPending} onClick={() => cancel.mutate()} className={side}>
														Cancel
													</Button>
												)
											}
										/>
									) : (
										<Row
											lead={<IconTile icon={Download} />}
											title={`Version from ${since(d.code_at)}`}
											sub={d.closed ? "Gets the newest one" : "After 22:00 or Sunday"}
											end={
												<Button size="sm" variant="secondary" disabled={!!work || !d.closed} onClick={() => setAsk("update_code")} className={side}>
													Update
												</Button>
											}
										/>
									)}
									{d.back_at && (
										<Row
											lead={<IconTile icon={Undo2} />}
											title="Go back"
											sub={`To ${since(d.back_at)}`}
											end={
												<Button size="sm" variant="secondary" disabled={dead || !d.closed || waiting} onClick={() => setAsk("back_code")} className={side}>
													Go back
												</Button>
											}
										/>
									)}
									{result && <p className={`border-t border-base-200 px-4 py-3 text-[15px] leading-snug ${result.bad ? "text-error-content" : "text-muted"}`}>{result.text}</p>}
								</>
							)}
						</Group>
					</div>
					<div className="mt-4 lg:mt-0">
						<Group title="Last sounds">
							{d.sounds.length === 0 && <p className="px-4 py-4 text-[15px] text-muted">No sounds yet</p>}
							{d.sounds.map((s) => {
								const [Icon, word] = STATES[s.state];
								return (
									<Row
										key={s.id}
										title={s.title || s.sound.replace(/_/g, " ")}
										sub={since(s.at)}
										end={
											<span className={`flex items-center gap-1.5 text-[15px] ${s.state === "failed" ? "text-error-content" : "text-muted"}`}>
												<Icon className="size-4" aria-hidden />
												{word}
											</span>
										}
									/>
								);
							})}
						</Group>
					</div>
				</div>
			)}
			<Sheet
				open={!!ask}
				onOpenChange={(o) => !o && setAsk(null)}
				title={ask === "update_code" && off ? "Update when the laptop turns on?" : ASKS[ask ?? "restart"].title}
				footer={
					<>
						<Button variant="danger" onClick={() => setAsk(null)}>
							Cancel
						</Button>
						<Button onClick={run}>{ASKS[ask ?? "restart"].yes}</Button>
					</>
				}>
				<p className="py-2 text-center text-[15px] leading-relaxed">{ask === "update_code" ? "Tickets and sounds stop for up to a minute. If the new version doesn’t start, the old one comes back by itself." : "Tickets and sounds wait until it’s back."}</p>
			</Sheet>
		</>
	);
};

// Settings › Shop device: the laptop that prints the tickets and plays the sounds (mockups/2026-12-30-shop-device.html).
const ShopDevicePage = () => {
	useShellHeader({ backTo: "/settings", backLabel: "Settings", title: "Shop device" });
	const { data, isPending, refetch } = useShopDevice();
	return (
		<div className="pb-10">
			<div className="mb-4 hidden items-center gap-2 lg:flex">
				<Link to="/settings" className="text-[15px] text-muted hover:text-base-content">
					Settings
				</Link>
				<span className="text-muted">/</span>
				<h1 className="!text-xl !font-semibold !leading-normal">Shop device</h1>
			</div>
			{data ? <Page device={data} /> : isPending ? <p className="px-1 text-muted">Loading</p> : <ErrorState title="Couldn’t load the shop laptop" onRetry={refetch} />}
		</div>
	);
};

export default ShopDevicePage;
