// Counting cash by note (docs/overhaul/2026-12-13-cash-count-design.md). Coins aren't counted.
export const NOTES = [1000, 500, 100, 50, 20];
const SMALL = [100, 50, 20];

export const emptyNotes = () => Object.fromEntries(NOTES.map((n) => [n, 0]));
export const notesTotal = (notes) => NOTES.reduce((s, n) => s + n * (Number(notes?.[n]) || 0), 0);
export const smallNotesTotal = (notes) => SMALL.reduce((s, n) => s + n * (Number(notes?.[n]) || 0), 0);
export const toNotesPayload = (notes) => Object.fromEntries(Object.entries(notes).filter(([, c]) => c > 0));

// Notes swapped for coins are logged as a "Coins" expense from the drawer: the money is still in the shop.
export const COIN_NAME = "Coins";
export const isCoinBuy = (e) => e?.paid_by === "cash_drawer" && e?.description?.trim().toLowerCase() === "coins";
