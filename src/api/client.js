// Shared by every src/api module: unwraps Supabase's { data, error } into a value or an ApiError.
export class ApiError extends Error {
	constructor(message, { cause, code } = {}) {
		super(message);
		this.name = "ApiError";
		this.cause = cause;
		this.code = code;
	}
}

export const run = async (request) => {
	let result;
	try {
		result = await request;
	} catch (e) {
		if (e instanceof ApiError) throw e;
		throw new ApiError("Network problem, try again", { cause: e });
	}
	const { data, error } = result;
	if (error) throw new ApiError(error.message || "Something went wrong", { cause: error, code: error.code });
	return data;
};
