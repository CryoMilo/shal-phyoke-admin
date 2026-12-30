import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAddEmergency, useEmergency, useEmergencyQty, useMine, usePassEmergency } from "../../queries/buying";
import { useT } from "../../i18n/language";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { PickSheet } from "./PickSheet";
import { Bar, Empty, H3, Head, Quiet, StaffRow, card, column, listRow } from "./parts";

// One question: do you need anything? Answering for the others is one tap further, so one phone is enough.
// home: where Done goes, or null beside the list of orders on a computer. mine: my item ids, offered first.
export const EmergencyPage = ({ home, mine }) => {
	const t = useT();
	const go = useNavigate();
	const { data, error, refetch } = useEmergency();
	const [adding, setAdding] = useState(false);
	const [forOthers, setForOthers] = useState(false);
	const add = useAddEmergency();
	const pass = usePassEmergency();
	const qty = useEmergencyQty();
	if (error && !data) return <ErrorState title={t("couldntLoad")} message={t("checkConnection")} retryLabel={t("tryAgain")} onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	const leave = () => go({ to: home });
	if (!data.id)
		return (
			<Empty title={t("noEmergency")}>
				{home && (
					<Button variant="secondary" onClick={leave}>
						{t("back")}
					</Button>
				)}
			</Empty>
		);
	const { items, people, me } = data;
	const open = people.filter((p) => !p.answer);
	const asked = open.some((p) => p.id === me);
	const others = open.filter((p) => p.id !== me);
	return (
		<div className={column}>
			<Head title={t("emergencyOrder")} />
			<ul className={card}>
				{items.map((i) => (
					<StaffRow key={i.item} name={i.my} sub={i.added_name} qty={i.qty} unit={i.unit} onQty={(q) => qty.mutate({ item: i.item, qty: q })} />
				))}
			</ul>
			{!asked && (
				<Button variant="secondary" className="mt-3 w-full" onClick={() => setAdding(true)}>
					{t("addItem")}
				</Button>
			)}
			{others.length > 0 && (
				<section className="mt-6">
					{forOthers ? (
						<>
							<H3>{t("notAnswered")}</H3>
							<ul className={card}>
								{others.map((p) => (
									<li key={p.id} className={`flex min-h-14 items-center justify-between gap-3 px-4 py-1.5 ${listRow}`}>
										<b className="text-base font-semibold">{p.name}</b>
										<button
											type="button"
											aria-label={t("nothingFor", p)}
											disabled={pass.isPending}
											onClick={() => pass.mutate([p.id])}
											className="press h-11 flex-none rounded-field bg-base-200 px-4 text-[15px] font-semibold">
											{t("nothing")}
										</button>
									</li>
								))}
							</ul>
							{others.length > 1 && (
								<Quiet disabled={pass.isPending} onClick={() => pass.mutate(others.map((p) => p.id))}>
									{t("nothingForAll")}
								</Quiet>
							)}
						</>
					) : (
						<div className="text-center">
							<p className="text-sm leading-[1.7] text-muted">{t("waitingFor", { names: others.map((p) => p.name) })}</p>
							<Quiet onClick={() => setForOthers(true)}>{t("answerForThem")}</Quiet>
						</div>
					)}
				</section>
			)}
			{(asked || home) && (
				<Bar>
					{asked ? (
						<>
							<Button variant="secondary" loading={pass.isPending} onClick={() => pass.mutate([me])}>
								{t("nothingForMe")}
							</Button>
							<Button onClick={() => setAdding(true)}>{t("needSomething")}</Button>
						</>
					) : (
						<Button onClick={leave}>{t(others.length ? "back" : "done")}</Button>
					)}
				</Bar>
			)}
			<PickSheet choices={data.choices} mine={mine} open={adding} onOpenChange={setAdding} busy={add.isPending} title={t("whatNeeded")} onPick={(ids, close) => add.mutate(ids, { onSuccess: close })} />
		</div>
	);
};

export const StaffEmergencyPage = () => {
	const t = useT();
	const mine = useMine().data?.items.map((i) => i.item);
	useShellHeader({ backTo: "/stock", backLabel: t("myItems"), title: t("emergency"), iconOnly: true });
	return <EmergencyPage home="/stock" mine={mine} />;
};
