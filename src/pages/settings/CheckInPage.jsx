import { useState } from "react";
import { Laptop, MapPin, Printer, RefreshCw } from "lucide-react";
import { useCheckInSetup, useNewCheckInCode, useRemoveStaffPhone, useSetShopSpot, useStaffPhones } from "../../queries/checkIns";
import { useEmployees, usePhotoUrls } from "../../queries/employees";
import { readPlace, reported } from "../../components/checkIns/checkInLogic";
import { Avatar } from "../../components/employees/Avatar";
import { Group, IconTile, Row, SettingsPage } from "../../components/settings/parts";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { Sheet } from "../../components/ui/Sheet";
import { Skeleton } from "../../components/ui/Skeleton";
import { showToast } from "../../utils/toastUtils";

const TOO_VAGUE = 100; // metres; a worse reading would put the shop in the wrong place
const since = (at) => `Since ${new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" })}`;

const CheckInPage = () => {
	const setupQ = useCheckInSetup();
	const phonesQ = useStaffPhones();
	const employees = (useEmployees().data ?? []).filter((e) => e.is_active);
	const photos = usePhotoUrls(employees.map((e) => e.photo_path));
	const setSpot = useSetShopSpot();
	const newCode = useNewCheckInCode();
	const removePhone = useRemoveStaffPhone();
	const [placing, setPlacing] = useState(false);
	const [asking, setAsking] = useState(null); // { title, text, yes, run }

	const setHere = async () => {
		setPlacing(true);
		const spot = await readPlace();
		if (!spot) showToast.error("Allow location for this site, then try again.");
		else if (spot.accuracy > TOO_VAGUE) showToast.error("Your phone can’t place itself well enough. Step near the door and try again.");
		else await setSpot.mutateAsync({ lat: spot.lat, lng: spot.lng }).catch(() => {}); // the shared handler has shown the error
		setPlacing(false);
	};
	const confirm = async () => {
		await asking.run().catch(() => {}); // the shared handler has shown the error
		setAsking(null);
	};

	const setup = setupQ.data;
	const failed = [setupQ, phonesQ].find((q) => q.isError && !q.data);
	const phones = Object.fromEntries((phonesQ.data ?? []).map((p) => [p.employee_id, p]));
	return (
		<SettingsPage title="Staff check-in">
			{failed ? (
				<ErrorState title="Couldn’t load this page" onRetry={failed.refetch} />
			) : !setup || !phonesQ.data ? (
				<Skeleton lines={8} />
			) : (
				<>
					<Group
						title="Where the shop is"
						help={
							<>
								<span className="block">{setup.here_ok ? "This phone is on the shop’s internet." : "This phone isn’t on the shop’s internet."}</span>
								Stand in the shop when you tap Set here.
							</>
						}>
						<Row
							lead={<IconTile icon={Laptop} />}
							title="Shop internet"
							sub={reported(setup.seen_at)}
							end={<Badge tone={setup.working ? "success" : "warning"}>{setup.working ? "Working" : "Off"}</Badge>}
						/>
						<Row
							lead={<IconTile icon={MapPin} />}
							title="Shop location"
							sub={setup.spot_set ? `Backup check, within ${setup.radius_m} m` : "Not set yet"}
							end={
								<Button variant="secondary" size="sm" loading={placing} onClick={setHere}>
									Set here
								</Button>
							}
						/>
					</Group>
					<Group title="QR code">
						<Row lead={<IconTile icon={Printer} />} title="Print the QR" sub="One A5 page for the wall" onClick={() => window.open("/check-in-qr", "_blank")} />
						<Row
							lead={<IconTile icon={RefreshCw} />}
							title="Make a new QR"
							sub="The old print stops working"
							onClick={() => setAsking({ title: "Make a new QR?", text: "The old print stops working. Print the new one and put it up.", yes: "Make new QR", run: () => newCode.mutateAsync() })}
						/>
					</Group>
					<Group title="Phones, one each" help="Got a new phone? Remove the old one. Their next check-in sets the new one.">
						{employees.map((e) => (
							<Row
								key={e.id}
								lead={<Avatar person={e} url={photos[e.photo_path]} size="sm" />}
								title={e.name}
								sub={phones[e.id] ? since(phones[e.id].since) : "No phone yet"}
								end={
									phones[e.id] && (
										<button
											type="button"
											aria-label={`Remove ${e.name}’s phone`}
											className="press min-h-11 px-1 text-[13.5px] font-semibold text-error-content"
											onClick={() =>
												setAsking({ title: `Remove ${e.name}’s phone?`, text: "The next phone they check in with becomes theirs.", yes: "Remove", run: () => removePhone.mutateAsync(e.id) })
											}>
											Remove
										</button>
									)
								}
							/>
						))}
					</Group>
				</>
			)}
			{asking && (
				<Sheet
					open
					onOpenChange={(o) => !o && setAsking(null)}
					title={asking.title}
					description={asking.text}
					footer={
						<>
							<Button variant="danger" onClick={() => setAsking(null)}>
								Cancel
							</Button>
							<Button loading={newCode.isPending || removePhone.isPending} onClick={confirm}>
								{asking.yes}
							</Button>
						</>
					}
				/>
			)}
		</SettingsPage>
	);
};

export default CheckInPage;
