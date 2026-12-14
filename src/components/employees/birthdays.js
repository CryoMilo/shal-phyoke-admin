import { toBangkokDateString } from "../../utils/dateUtils";

// Days from today (Bangkok) to the next birthday: 0 today, null without a birthday.
export const birthdayIn = (birthday, today = toBangkokDateString()) => {
	if (!birthday) return null;
	const [y, m, d] = today.split("-").map(Number);
	const [, bm, bd] = birthday.split("-").map(Number);
	const t = Date.UTC(y, m - 1, d);
	let next = Date.UTC(y, bm - 1, bd);
	if (next < t) next = Date.UTC(y + 1, bm - 1, bd);
	return Math.round((next - t) / 864e5);
};

export const ageOn = (birthday, today = toBangkokDateString()) => {
	if (!birthday) return null;
	const [y, m, d] = today.split("-").map(Number);
	const [by, bm, bd] = birthday.split("-").map(Number);
	return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
};
