import logo from "../../assets/logo.png";

const LoginBrand = () => (
	<div className="flex flex-col items-center">
		<img src={logo} alt="" className="size-20 rounded-full bg-base-100 p-2 shadow-card" />
		<h1 className="mt-3 text-2xl font-bold text-secondary">Shal Phyoke</h1>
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
