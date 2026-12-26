// A coupon is { amount, percent }: baht or a percent off the food, never the delivery fee.
export const couponText = ({ amount, percent }) => (percent ? `${Number(amount)}%` : `฿${Number(amount)}`);
// What it takes off, as the database's coupon_off works it out: whole baht, never more than the food.
export const couponOff = ({ amount, percent }, food) => Math.min(percent ? Math.round((food * Number(amount)) / 100) : Number(amount), food);
