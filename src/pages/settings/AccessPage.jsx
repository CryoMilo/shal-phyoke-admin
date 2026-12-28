import { DEFAULT_PERMISSIONS, useSaveStaffAccess, useStaffAccess } from "../../queries/settings";
import { DEFAULT_OPENING_DAYS } from "../../constants";
import { Group, Row, SettingsPage, Switch } from "../../components/settings/parts";

// The pages a role can be given. Employees (salaries, documents) and Cash are never staff pages.
const PAGES = [
	["Dashboard", "/dashboard"],
	["Orders", "/orders"],
	["Customers", "/customers"],
	["Menu (dishes and combos)", "/regular-menu"],
	["Daily expenses", "/daily-expenses"],
	["Monthly overheads", "/monthly-overheads"],
	["Employees", "/employees", "admin"],
	["Quick notes", "/quick-note-settings"],
	["Closing stock", "/closing-stock"],
	["My items (counts and arrivals)", "/stock", "staff"],
	["Buying", "/buying", "admin"],
];

// Settings › Pages each role sees: one switch per page, saved straight away.
const AccessPage = () => {
	const { data, isPending } = useStaffAccess();
	const save = useSaveStaffAccess();
	const permissions = data?.permissions ?? DEFAULT_PERMISSIONS;
	const toggle = (role, path, on) =>
		save
			.mutateAsync({
				openingDays: data?.openingDays ?? DEFAULT_OPENING_DAYS,
				permissions: { ...permissions, [role]: on ? [...permissions[role], path] : permissions[role].filter((p) => p !== path) },
			})
			.catch(() => {}); // the shared mutation error toast already told the user

	return (
		<SettingsPage title="Pages each role sees" help="Settings and Cash are always admin-only.">
			{[
				["Admin", "admin"],
				["Staff", "staff"],
			].map(([title, role]) => (
				<Group key={role} title={title}>
					{PAGES.filter(([, , only]) => !only || role === only).map(([name, path]) => (
						<Row
							key={path}
							title={name}
							end={
								<Switch
									label={`${title} sees ${name}`}
									on={permissions[role].includes(path)}
									disabled={isPending || save.isPending}
									onChange={(on) => toggle(role, path, on)}
								/>
							}
						/>
					))}
				</Group>
			))}
		</SettingsPage>
	);
};

export default AccessPage;
