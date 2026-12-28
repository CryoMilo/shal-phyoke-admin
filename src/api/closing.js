import { supabase } from "../services/supabase";
import { run } from "./client";

// Closing stock: what is left at the end of the shift. Staff read and save today through the functions; admins any day.
// { day, items: [{ id, name, unit, app }], report: { lines, saved_name, saved_at } | null }
export const closingSheet = (day) => run(supabase.rpc("closing_sheet", day ? { p_day: day } : {}));
// seen: saved_at of the report being corrected, so nobody overwrites one they haven't seen.
export const saveClosing = ({ day, lines, seen }) => run(supabase.rpc("save_closing", { p_day: day, p_lines: lines, p_seen: seen ?? null }));

// Admins only. Removed items are kept: old days still show them.
export const listClosingReports = (from, to) => run(supabase.from("closing_reports").select("day, lines, saved_name, saved_at").gte("day", from).lte("day", to));
export const listClosingItems = () => run(supabase.from("closing_items").select("id, name, unit, position, stock_kind, stock_id, removed_at").order("position").order("name"));
export const saveClosingItems = (rows) => run(supabase.from("closing_items").upsert(rows));
