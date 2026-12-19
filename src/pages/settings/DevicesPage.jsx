import DeviceAccounts from "../../components/accounts/DeviceAccounts";
import { SettingsPage } from "../../components/settings/parts";

// Settings › Device accounts: the shop tablets' PIN sign-ins, as before.
const DevicesPage = () => (
	<SettingsPage title="Device accounts">
		<DeviceAccounts />
	</SettingsPage>
);

export default DevicesPage;
