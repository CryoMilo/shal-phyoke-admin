import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { FormPage } from "../ui/FormPage";
import { Field } from "../ui/Field";
import { DateField, TimeField } from "../ui/PickerFields";
import { Segmented } from "../ui/Segmented";
import { Button } from "../ui/Button";
import { Avatar } from "./Avatar";
import { useCreateEmployee, useUpdateEmployee, useUploadPhoto } from "../../queries/employees";
import { USERNAME_RE, PIN_RE } from "../../utils/roles";
import { toBangkokDateString } from "../../utils/dateUtils";
import { showToast } from "../../utils/toastUtils";

const empty = () => ({
	name: "",
	phone: "",
	position: "",
	birthday: "",
	hire_date: toBangkokDateString(),
	shift_start: "",
	shift_end: "",
	payType: "salary",
	amount: "",
	bank_name: "",
	bank_account: "",
	address: "",
});

const fromEmployee = (e) => ({
	name: e.name ?? "",
	phone: e.phone ?? "",
	position: e.position ?? "",
	birthday: e.birthday ?? "",
	hire_date: e.hire_date ?? "",
	shift_start: e.shift_start?.slice(0, 5) ?? "",
	shift_end: e.shift_end?.slice(0, 5) ?? "",
	payType: e.salary != null ? "salary" : "daily",
	amount: String(e.salary ?? e.daily_rate ?? ""),
	bank_name: e.bank_name ?? "",
	bank_account: e.bank_account ?? "",
	address: e.address ?? "",
});

const blank = (v) => (v === "" ? null : v);

// New employee (employee = null) or Edit details. A side sheet on desktop, its own page on phones.
const EmployeeForm = ({ open, onOpenChange, employee = null, photoUrl }) => {
	const [v, setV] = useState(empty);
	const [account, setAccount] = useState({ on: true, username: "", pin: "" });
	const [photo, setPhoto] = useState(null);
	const [errors, setErrors] = useState({});
	const create = useCreateEmployee();
	const update = useUpdateEmployee();
	const upload = useUploadPhoto();

	useEffect(() => {
		if (!open) return;
		setV(employee ? fromEmployee(employee) : empty());
		setAccount({ on: !employee, username: "", pin: "" });
		setPhoto(null);
		setErrors({});
	}, [open, employee]);

	const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
	const preview = photo ? URL.createObjectURL(photo) : photoUrl;

	const validate = () => {
		const e = {};
		if (!v.name.trim()) e.name = "Enter a name";
		if (!v.phone.trim()) e.phone = "Enter a phone number";
		if (!(Number(v.amount) > 0)) e.amount = "Enter the pay";
		if (!!v.bank_name.trim() !== !!v.bank_account.trim()) e.bank_account = "Fill in both the bank and the account number, or neither";
		if (!employee && account.on) {
			if (!USERNAME_RE.test(account.username.trim().toLowerCase())) e.username = "3–20 lowercase letters, numbers, dot, dash or underscore";
			if (!v.birthday && !PIN_RE.test(account.pin)) e.pin = "Enter a birthday above (it becomes the starting PIN) or a 6-digit PIN";
			if (account.pin && !PIN_RE.test(account.pin)) e.pin = "The PIN must be 6 digits";
		}
		setErrors(e);
		return !Object.keys(e).length;
	};

	const save = async () => {
		if (!validate()) return;
		const fields = {
			name: v.name.trim(),
			phone: v.phone.trim(),
			position: blank(v.position.trim()),
			birthday: blank(v.birthday),
			hire_date: v.hire_date || toBangkokDateString(),
			shift_start: blank(v.shift_start),
			shift_end: blank(v.shift_end),
			salary: v.payType === "salary" ? Number(v.amount) : null,
			daily_rate: v.payType === "daily" ? Number(v.amount) : null,
			bank_name: blank(v.bank_name.trim()),
			bank_account: blank(v.bank_account.replace(/\s/g, "")),
			address: blank(v.address.trim()),
		};
		try {
			let id = employee?.id;
			if (employee) await update.mutateAsync({ id, updates: fields });
			else {
				const res = await create.mutateAsync({
					employee: fields,
					username: account.on ? account.username.trim().toLowerCase() : "",
					pin: account.on ? account.pin : "",
				});
				id = res.employee.id;
			}
			if (photo) await upload.mutateAsync({ id, file: photo });
			onOpenChange(false);
		} catch (err) {
			showToast.error(err.message);
		}
	};

	const busy = create.isPending || update.isPending || upload.isPending;
	return (
		<FormPage
			open={open}
			onOpenChange={onOpenChange}
			title={employee ? "Edit details" : "New employee"}
			footer={
				<>
					<Button variant="secondary" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button loading={busy} onClick={save}>
						{employee ? "Save" : "Add employee"}
					</Button>
				</>
			}>
			<label className="mx-auto mb-4 flex w-fit cursor-pointer flex-col items-center gap-1.5 text-[13px] text-muted">
				<span className="relative">
					<Avatar person={employee ?? { id: "new", name: v.name }} url={preview} size="lg" />
					<span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border border-base-300 bg-base-100 text-base-content">
						<Camera className="size-4" aria-hidden />
					</span>
				</span>
				{preview ? "Change photo" : "Add photo"}
				<input type="file" accept="image/*" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
			</label>

			<Field label="Name" value={v.name} onChange={set("name")} error={errors.name} />
			<div className="grid grid-cols-2 gap-3">
				<Field label="Phone" type="tel" value={v.phone} onChange={set("phone")} error={errors.phone} />
				<Field label="Position" value={v.position} onChange={set("position")} placeholder="Cashier" />
			</div>
			<div className="grid grid-cols-2 gap-3">
				<DateField label="Birthday" optional value={v.birthday} max={toBangkokDateString()} onChange={(birthday) => setV((s) => ({ ...s, birthday }))} />
				<DateField label="Hire date" value={v.hire_date} onChange={(hire_date) => setV((s) => ({ ...s, hire_date }))} />
			</div>
			<div className="grid grid-cols-2 gap-3">
				<TimeField label="Shift start" optional value={v.shift_start} onChange={(shift_start) => setV((s) => ({ ...s, shift_start }))} />
				<TimeField label="Shift end" optional initial="17:00" value={v.shift_end} onChange={(shift_end) => setV((s) => ({ ...s, shift_end }))} />
			</div>
			<div className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">Pay</div>
				<Segmented
					options={[
						{ value: "salary", label: "Monthly salary" },
						{ value: "daily", label: "Daily rate" },
					]}
					value={v.payType}
					onChange={(payType) => setV((s) => ({ ...s, payType }))}
				/>
			</div>
			<Field
				label={v.payType === "salary" ? "Monthly salary" : "Daily rate"}
				prefix="฿"
				inputMode="decimal"
				value={v.amount}
				onChange={set("amount")}
				error={errors.amount}
			/>
			<div className="grid grid-cols-2 gap-3">
				<Field label="Bank (optional)" value={v.bank_name} onChange={set("bank_name")} placeholder="KBank" />
				<Field label="Account number" inputMode="numeric" value={v.bank_account} onChange={set("bank_account")} error={errors.bank_account} />
			</div>
			<p className="-mt-1 mb-3 text-xs text-muted">With a bank account they are paid by transfer; without, in cash.</p>
			<Field label="Address (optional)" value={v.address} onChange={set("address")} />

			{!employee && (
				<div className="rounded-box bg-base-200 p-3">
					<label className="flex items-center gap-2 text-[14px] font-medium">
						<input type="checkbox" className="checkbox checkbox-sm" checked={account.on} onChange={(e) => setAccount((a) => ({ ...a, on: e.target.checked }))} />
						Create a PIN account now
					</label>
					{account.on && (
						<div className="mt-3 grid grid-cols-2 gap-3">
							<Field
								size="sm"
								label="Username"
								autoCapitalize="none"
								value={account.username}
								onChange={(e) => setAccount((a) => ({ ...a, username: e.target.value }))}
								error={errors.username}
							/>
							<Field
								size="sm"
								label={v.birthday ? "PIN (optional)" : "6-digit PIN"}
								inputMode="numeric"
								maxLength={6}
								value={account.pin}
								onChange={(e) => setAccount((a) => ({ ...a, pin: e.target.value.replace(/\D/g, "") }))}
								error={errors.pin}
								hint={v.birthday ? "Empty: the birthday (ddmmyy) is the starting PIN" : undefined}
							/>
						</div>
					)}
				</div>
			)}
		</FormPage>
	);
};

export default EmployeeForm;
