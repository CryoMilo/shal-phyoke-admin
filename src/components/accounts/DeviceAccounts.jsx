import { useEffect, useState } from "react";
import { Plus, KeyRound, Unlock, Trash2, Tablet } from "lucide-react";
import useAccountStore, { isLocked } from "../../stores/accountStore";
import PinAccountModal from "./PinAccountModal";
import DeleteConfirmationModal from "../common/DeleteConfirmationModal";
import { MODULE_LABELS } from "../../utils/roles";

// Shared shop devices (tablets, the counter PC): username + PIN, limited to POS and/or Menu.
const DeviceAccounts = () => {
	const { accounts, loading, fetchAccounts, run } = useAccountStore();
	const [modal, setModal] = useState(null); // { type: "create" } | { type: "pin", account }
	const [deleting, setDeleting] = useState(null);

	useEffect(() => {
		fetchAccounts();
	}, [fetchAccounts]);

	const devices = accounts.filter((a) => a.kind === "device");

	const toggleModule = (account, module) => {
		const next = account.allowed_modules.includes(module)
			? account.allowed_modules.filter((m) => m !== module)
			: [...account.allowed_modules, module];
		if (next.length === 0) return; // a device needs at least one module
		run("update_device", { id: account.id, allowed_modules: next }, `${account.username}: access updated. It applies at its next sign-in.`);
	};

	return (
		<section className="card bg-base-100 border border-base-200 mt-6">
			<div className="card-body">
				<div className="flex flex-wrap justify-between items-center gap-3">
					<div>
						<h2 className="card-title">
							<Tablet className="w-5 h-5" /> Device accounts
						</h2>
						<p className="text-sm text-base-content/60">Shared tablets and the counter PC sign in with a username and PIN.</p>
					</div>
					<button className="btn btn-primary btn-sm" onClick={() => setModal({ type: "create" })}>
						<Plus className="w-4 h-4" /> Add device
					</button>
				</div>

				{loading && devices.length === 0 ? (
					<span className="loading loading-spinner" />
				) : devices.length === 0 ? (
					<p className="text-base-content/50 py-4">No device accounts yet.</p>
				) : (
					<div className="overflow-x-auto">
						<table className="table">
							<thead>
								<tr>
									<th>Username</th>
									<th>Can open</th>
									<th>Last sign-in</th>
									<th></th>
								</tr>
							</thead>
							<tbody>
								{devices.map((d) => (
									<tr key={d.id}>
										<td className="font-medium">
											{d.username}
											{isLocked(d) && <span className="badge badge-error badge-sm ml-2">Locked</span>}
										</td>
										<td>
											<div className="flex flex-wrap gap-3">
												{Object.entries(MODULE_LABELS).map(([m, label]) => (
													<label key={m} className="label cursor-pointer gap-2 p-0">
														<input
															type="checkbox"
															className="checkbox checkbox-xs"
															checked={d.allowed_modules.includes(m)}
															onChange={() => toggleModule(d, m)}
														/>
														<span className="label-text text-sm">{label}</span>
													</label>
												))}
											</div>
										</td>
										<td className="text-sm">{d.last_login_at ? new Date(d.last_login_at).toLocaleString("en-GB", { timeZone: "Asia/Bangkok" }) : "Never"}</td>
										<td>
											<div className="flex gap-1 justify-end">
												{isLocked(d) && (
													<button className="btn btn-ghost btn-xs" onClick={() => run("unlock", { id: d.id }, `${d.username} unlocked`)}>
														<Unlock className="w-3.5 h-3.5" /> Unlock
													</button>
												)}
												<button className="btn btn-ghost btn-xs" onClick={() => setModal({ type: "pin", account: d })}>
													<KeyRound className="w-3.5 h-3.5" /> Reset PIN
												</button>
												<button className="btn btn-ghost btn-xs text-error" aria-label={`Delete ${d.username}`} onClick={() => setDeleting(d)}>
													<Trash2 className="w-3.5 h-3.5" />
												</button>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</div>

			{modal?.type === "create" && (
				<PinAccountModal
					title="New device account"
					askUsername
					askModules
					onClose={() => setModal(null)}
					onSubmit={({ username, pin, modules }) =>
						run("create_device", { username, pin, allowed_modules: modules }, `Device ${username} created`)
					}
				/>
			)}
			{modal?.type === "pin" && (
				<PinAccountModal
					title={`New PIN for ${modal.account.username}`}
					onClose={() => setModal(null)}
					onSubmit={({ pin }) => run("set_pin", { id: modal.account.id, pin }, "PIN changed")}
				/>
			)}
			<DeleteConfirmationModal
				isOpen={!!deleting}
				onClose={() => setDeleting(null)}
				onConfirm={async () => {
					await run("delete_account", { id: deleting.id }, `${deleting.username} deleted`);
					setDeleting(null);
				}}
				title="Delete device account?"
				message={`${deleting?.username} will no longer be able to sign in. Orders it created are kept.`}
			/>
		</section>
	);
};

export default DeviceAccounts;
