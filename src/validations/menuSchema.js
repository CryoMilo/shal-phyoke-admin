// src/validations/menuSchema.js
import { z } from "zod";

export const menuSchema = z.object({
	name_burmese: z.string().min(1, "Burmese name is required"),
	name_english: z.string().min(1, "English name is required"),
	name_thai: z.string().optional(),
	price: z.number({ error: "Enter a price" }).min(0, "Price must be 0 or greater"),
	// The DB enum: the six POS categories plus Other, Combo and Discontinued.
	category: z.enum(["Salad", "Rice", "Noodles", "Drink", "Extra", "Snack", "Other", "Combo", "Discontinued"]),
	taste_profile: z.string().optional(),
	description: z.string().optional(),
	image_url: z.string().nullable().optional().or(z.literal("")),
	sensitive_ingredients: z.string().optional(),
	is_active: z.boolean().default(true),
	is_regular: z.boolean().default(false),
	is_vegan: z.boolean().default(false),
	quick_note_ids: z.array(z.string()).default([]),
	tags: z.array(z.string()).nullable().optional().default([]),
	aliases: z.any().optional().default([]),
	requires_addon: z.boolean().default(false),
	requires_stock_check: z.boolean().default(false),
	safe_count: z.string().optional().default(""), // Safe to sell first, as typed (menuDraft toPayload)
	suggest_id: z.string().nullable().optional().default(null), // If out, suggest (Pillow offers it)
	group_name: z.string().max(60, "Keep the group name short").optional().default(""), // menu grouping (2026-12-23)
	// A combo's steps live in the combo_steps tables (api/menu saveComboSteps).
	is_combo: z.boolean().default(false),
});
