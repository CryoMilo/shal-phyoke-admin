-- If out, suggest (Damian, 2026-12-20): a dish names another dish Pillow offers while it is out,
-- e.g. ဖက်တီး (ကြက်) → ဖက်တီး (ကြက်ပေါင် 2တုံး) while the giant fried chicken is out.
alter table public.menu_items
  add column suggest_id uuid references public.menu_items (id) on delete set null;
