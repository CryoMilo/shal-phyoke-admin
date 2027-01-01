// Units for tests, as the database gives them.
const unit = (id, my, en, th, collection = false) => ({ id, my, en, th, collection, removed_at: null });
export const SOME_UNITS = [
	unit("pack", "ထုပ်", "Bag", "ถุง"), unit("bottle", "ဘူး", "Bottle", "ขวด"), unit("kg", "ကီလို", "Kg", "กก."), unit("piece", "လုံး", "Piece", ""), unit("box", "ပုံး", "Box", "ลัง"),
	unit("dozen", "ဒါဇင်", "Dozen", "โหล", true), unit("tray", "ဗန်း", "Tray", "ถาด", true),
];
