// src/pages/Login.jsx
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "../contexts/AuthContext";
import logo from "../assets/logo.png";
import { AlertCircleIcon } from "lucide-react";
import { roleOf, homePathFor } from "../utils/roles";

const Login = () => {
	const [mode, setMode] = useState("pin"); // "pin" for staff/devices, "email" for the admin
	const [username, setUsername] = useState("");
	const [pin, setPin] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");
	const { signIn, signInWithPin } = useAuth();
	const navigate = useNavigate();

	const handleSubmit = async (e) => {
		e.preventDefault();
		setLoading(true);
		setError("");

		const { data, error } =
			mode === "pin"
				? await signInWithPin(username.trim().toLowerCase(), pin)
				: await signIn(email, password);

		if (error) {
			setError(error.message);
			setLoading(false);
		} else {
			const { role, modules } = roleOf(data.user);
			navigate({ to: homePathFor(role, modules) });
		}
	};

	return (
		<div
			className="min-h-screen flex items-center justify-center bg-cover bg-center bg-no-repeat relative"
			style={{
				backgroundImage: `linear-gradient(rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0.6)), url('/splash_bg.jpg')`,
			}}>
			<div className="card w-full max-w-md bg-base-100/95 backdrop-blur-sm shadow-2xl mx-4">
				<div className="card-body p-8">
					<div className="flex flex-col items-center">
						<div className="avatar mb-4">
							<div className="w-24 rounded-full shadow-lg bg-base-200 p-2">
								<img src={logo} alt="Shal Phyoke Logo" />
							</div>
						</div>
						<h2 className="text-3xl font-extrabold text-center text-primary">
							Shal Phyoke
						</h2>
						<p className="text-base-content/60 text-sm mt-1">
							Admin & Staff Portal
						</p>
					</div>

					{error && (
						<div className="alert alert-error mb-2 py-2 shadow-sm">
							<AlertCircleIcon className="w-5 h-5" />
							<span className="text-sm font-medium">{error}</span>
						</div>
					)}

					<form onSubmit={handleSubmit} className="space-y-2">
						{mode === "pin" ? (
							<>
								<div className="form-control">
									<label className="label pb-1" htmlFor="username">
										<span className="label-text font-bold">Username</span>
									</label>
									<input
										id="username"
										type="text"
										autoComplete="username"
										autoCapitalize="none"
										placeholder="your username"
										className="input input-bordered focus:input-primary transition-all w-full"
										value={username}
										onChange={(e) => setUsername(e.target.value)}
										required
									/>
								</div>
								<div className="form-control">
									<label className="label pb-1" htmlFor="pin">
										<span className="label-text font-bold">6-digit PIN</span>
									</label>
									<input
										id="pin"
										type="password"
										inputMode="numeric"
										autoComplete="current-password"
										pattern="[0-9]{6}"
										maxLength={6}
										placeholder="••••••"
										className="input input-bordered focus:input-primary transition-all w-full tracking-[0.5em]"
										value={pin}
										onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
										required
									/>
								</div>
							</>
						) : (
							<>
								<div className="form-control">
									<label className="label pb-1" htmlFor="email">
										<span className="label-text font-bold">Email Address</span>
									</label>
									<input
										id="email"
										type="email"
										placeholder="admin@shalphyoke.com"
										className="input input-bordered focus:input-primary transition-all w-full"
										value={email}
										onChange={(e) => setEmail(e.target.value)}
										required
									/>
								</div>
								<div className="form-control">
									<label className="label pb-1" htmlFor="password">
										<span className="label-text font-bold">Password</span>
									</label>
									<input
										id="password"
										type="password"
										placeholder="••••••••"
										className="input input-bordered focus:input-primary transition-all w-full"
										value={password}
										onChange={(e) => setPassword(e.target.value)}
										required
									/>
								</div>
							</>
						)}

						<div className="form-control mt-8">
							<button
								type="submit"
								className={`btn btn-primary btn-block text-lg h-12`}
								disabled={loading}>
								{loading ? "Loading" : "Sign In"}
							</button>
						</div>
					</form>

					<button
						type="button"
						className="btn btn-link btn-sm mt-2"
						onClick={() => {
							setMode(mode === "pin" ? "email" : "pin");
							setError("");
						}}>
						{mode === "pin" ? "Admin? Sign in with email" : "Staff? Sign in with username and PIN"}
					</button>

					<div className="mt-8 text-center border-t border-base-200">
						<p className="text-xs text-base-content/40">
							&copy; {new Date().getFullYear()} Shal Phyoke
							<br />
							Written and Maintained by Oak
						</p>
					</div>
				</div>
			</div>
		</div>
	);
};

export default Login;
