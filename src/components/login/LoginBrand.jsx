import logo from "../../assets/logo.png";

// The original login header: round logo, yellow name, "Admin & Staff Portal".
const LoginBrand = () => (
	<div className="flex flex-col items-center">
		<div className="w-24 rounded-full bg-base-200 p-2 shadow-lg">
			<img src={logo} alt="Shal Phyoke Logo" />
		</div>
		<h2 className="mt-4 text-center text-3xl font-extrabold text-primary">Shal Phyoke</h2>
		<p className="mt-1 text-sm text-muted">Admin &amp; Staff Portal</p>
	</div>
);

export default LoginBrand;

export const LoginCredit = () => (
	<p className="mt-8 text-center text-xs text-muted">
		&copy; {new Date().getFullYear()} Shal Phyoke
		<br />
		Written and Maintained by Oak
	</p>
);
