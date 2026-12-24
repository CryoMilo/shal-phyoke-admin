// Constant-time comparison, so a secret can't be guessed from response times.
export function sameSecret(got: string | null, want: string) {
	if (!want || got == null || got.length !== want.length) return false;
	let diff = 0;
	for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
	return diff === 0;
}
