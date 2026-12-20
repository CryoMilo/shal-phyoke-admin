-- Search words customers really type (docs/overhaul/2026-12-21-messenger-search-words.md), approved by Damian 2026-12-20.
-- Added to each dish's existing words. Names are matched ignoring spaces (several have stray ones). Bare ဖက်တီးထမင်း
-- (and its typo ဖက်တီထမင်း) get no word: Pillow asks which one.
with words(dish, add) as (values
  ('ဖက်တီး (ကြက်)', '["ဖက်တီးကြက်", "ဖက်တီးထမင်း ကြက်ကြော်", "Faty rice chicken"]'),
  ('မုန့်ဟင်းခါး (ပွဲသေး)', '["မုန့်ဟင်းခါး", "မုန့်ဟင်းခါးအလွတ်", "မုန့ဟင်းခါး", "မုန့်ဟင်းခါ"]'),
  ('ရှမ်းခေါက်ဆွဲ (အသုပ်)', '["ရှမ်း", "ရှမ်းသုပ်", "ရှမ်းခေါက်", "ရှမ်းခေါက်ဆွဲ အသုပ်"]'),
  ('ဖက်တီး (ကြက်ပေါင် 2တုံး)', '["ဖက်တီးထမင်း ကြက်ပေါင်", "ကြက်ပေါင်နဲ့", "giant ကြက်ပေါင်", "ကြက်ပေါက်လုံး"]'),
  ('အရမ်းစပ် ထမင်း', '["အရမ်းစပ်ထမင်း", "အရမ်းစပ်"]'),
  ('ဖက်တီး (ဝက်ကြော်)', '["ဖက်တီးထမင်း ဝက်သားကြော်", "ဝက်ကြော်နဲ့"]'),
  ('ဇလုံ(ခရမ်းချဉ်သီး)', '["ဇလုံထမင်း ခရမ်းချဉ်", "ဇလုံထမင်းခရမ်းချဉ်သီး"]'),
  ('တို့ဖူးနွေး', '["တိုဖူးနွေး", "တို့ဟူးနွေး", "တိုးဖူးနွေး"]'),
  ('Shal Phyoke မုန့်ဟင်းခါး', '["ရှယ်ဖြုတ်မုန့်ဟင်းခါး", "Shal pyoke moke hinn gar"]'),
  ('ဆီစမ်း ကြက်ပေါင်', '["ထမင်းဆီဆမ်း ကြက်ပေါင်", "ထမင်းဆီဆမ်းကြက်ပေါင်ကြော်"]'),
  ('နန်းကြီးသုပ်', '["နန်းကြီး", "နန်းကြီးသုတ်"]'),
  ('စမူဆာကြော်', '["စမူစာ"]'),
  ('ဘူသီးကြော်', '["ဘူးသီးကြော်", "ဘူးသီး"]'),
  ('ထမင်းသုပ် (အစပ်)', '["ထမင်းသုပ် အစပ်", "ထမင်းသုတ် ချဉ်ငံစပ်"]'),
  ('ဇလုံ(ချဉ်ပေါင်)', '["ဇလုံထမင်း ချဉ်ပေါင်အနှစ်နဲ့"]'),
  ('အီကြာကွေး', '["အီကြာ"]')
)
update public.menu_items m
set aliases = (select coalesce(jsonb_agg(distinct x), '[]'::jsonb)
               from jsonb_array_elements_text(coalesce(m.aliases, '[]'::jsonb) || w.add::jsonb) x)
from words w
where regexp_replace(m.name_burmese, '\s', '', 'g') = regexp_replace(w.dish, '\s', '', 'g')
  and m.archived_at is null and not m.is_combo;
