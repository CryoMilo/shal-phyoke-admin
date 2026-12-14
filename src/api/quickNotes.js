import { supabase } from "../services/supabase";
import { run } from "./client";

const now = () => new Date().toISOString();

// Every note, newest first (the library page); pickers derive the active ones.
export const listQuickNotes = () =>
	run(supabase.from("quick_notes").select("*").order("created_at", { ascending: false }));

export const addQuickNote = (note) =>
	run(supabase.from("quick_notes").insert([{ ...note, created_at: now(), updated_at: now() }]).select().single());

export const updateQuickNote = (id, updates) =>
	run(supabase.from("quick_notes").update({ ...updates, updated_at: now() }).eq("id", id).select().single());

export const duplicateQuickNote = async (id) => {
	const original = await run(supabase.from("quick_notes").select("*").eq("id", id).single());
	const { id: _id, created_at: _c, updated_at: _u, ...rest } = original;
	return addQuickNote({ ...rest, label: `${rest.label} (Copy)` });
};

export const deleteQuickNote = (id) => run(supabase.from("quick_notes").delete().eq("id", id));
