import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, CircleAlert, Clock, Download, Laptop, Loader2, Printer, RotateCw, Volume2, X } from "lucide-react";
import { useShellHeader } from "../../components/shell/useShellHeader";
import { useDeviceCommand, useDeviceVolume, useShopDevice } from "../../queries/shopDevice";
import { Group, IconTile, Row } from "../../components/settings/parts";
import { deviceProblem, since } from "../../components/settings/shopDevice";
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
		const ok = await send(command);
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

const Page = ({ device: d }) => {
	const send = useDeviceCommand();
	const [ask, setAsk] = useState(null);
	const [work, setWork] = useState(null);
	const problem = deviceProblem(d);
	const off = !d.online;
	const dead = off || !!work;
	const last = d.sounds.find((s) => s.state !== "waiting");

	const run = async () => {
		const kind = ask;
		setAsk(null);
		setWork(kind);
		// Finished when the app has started again after the press.
		const ok = await send(kind, (v) => new Date(v.started_at) > new Date(v.command.created_at), kind === "update" ? 300_000 : 60_000);
		setWork(null);
		if (!ok) showToast.error(kind === "update" ? "The update didn’t finish" : "The app didn’t restart");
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
									{work ? (work === "update" ? "Updating" : "Restarting") : off ? "Offline" : "Online"}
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
							<Row
								lead={<IconTile icon={RotateCw} />}
								title="Restart the app"
								sub="If something is stuck"
								end={
									<Button size="sm" variant="secondary" disabled={dead} onClick={() => setAsk("restart")} className={side}>
										Restart
									</Button>
								}
							/>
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
				title={ask === "update" ? "Update now?" : "Restart the app?"}
				footer={
					<>
						<Button variant="danger" onClick={() => setAsk(null)}>
							Cancel
						</Button>
						<Button onClick={run}>{ask === "update" ? "Update" : "Restart"}</Button>
					</>
				}>
				<p className="py-2 text-center text-[15px] leading-relaxed">Tickets and sounds wait until it’s back.</p>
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
