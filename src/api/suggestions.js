import { supabase } from "../services/supabase";
import { run } from "./client";

// Past notes for the suggestion bar: { general, items: { menu_item_id: [...] }, customer: {...} | null }.
export const noteSuggestions = (customerId = null) => run(supabase.rpc("note_suggestions", { p_customer_id: customerId }));

// Hidden suggestions of the given kinds ("order_note", "item_note", "expense").
export const listHiddenSuggestions = (kinds) =>
	run(supabase.from("suggestion_hidden").select("kind, text, hidden_at").in("kind", kinds).order("hidden_at", { ascending: false }));

export const hideSuggestion = (kind, text) => run(supabase.from("suggestion_hidden").upsert({ kind, text }));

export const showSuggestion = (kind, text) => run(supabase.from("suggestion_hidden").delete().eq("kind", kind).eq("text", text));
