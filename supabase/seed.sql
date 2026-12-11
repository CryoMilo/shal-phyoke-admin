-- Local-only seed for `supabase db reset` (never runs against production).
-- Contents: two test logins and the real menu/extras/quick notes/sidebar settings
-- copied from production on 2026-12-06 (business data only: no customers, orders or sales; three made-up employees at the end).
--
-- Test logins (local stack only):
--   admin@local.test / local-admin-123   role admin
--   staff@local.test / local-staff-123   role staff
-- Roles live in app_metadata only (Step 2). PIN accounts (staff/device) are created through the
-- staff-accounts Edge Function, not here.

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current, reauthentication_token)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated',
   'admin@local.test', extensions.crypt('local-admin-123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"admin"}', '{"full_name":"Local Admin"}', now(), now(),
   '', '', '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated',
   'staff@local.test', extensions.crypt('local-staff-123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"staff"}', '{"full_name":"Local Staff"}', now(), now(),
   '', '', '', '', '', '');

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, 'email',
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), now(), now(), now()
from auth.users where email in ('admin@local.test', 'staff@local.test');

-- Menu data: production's menu (copied 2026-12-06) in its Phase 3 shape (archived items,
-- combo steps, no Discontinued/Combo categories). Regenerated after stage 3.
--
-- PostgreSQL database dump
--



SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: app_settings; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.app_settings (key, value, updated_at) VALUES
	('sidebar_permissions', '{"openingDays": [1, 2, 3, 4, 5, 6], "permissions": {"admin": ["/dashboard", "/orders", "/combo-manager", "/daily-cash", "/daily-expenses", "/monthly-overheads", "/employee-management", "/bonus-tracker", "/quick-note-settings", "/regular-menu", "/customers", "/delivery-trips", "/trip-summary", "/inventory-items", "/procurement/insights", "/procurement", "/recipes", "/kitchen-logs"], "staff": ["/orders", "/combo-manager", "/all-menu", "/regular-menu", "/daily-cash", "/daily-expenses", "/quick-note-settings", "/trip-summary"]}, "autoPrintKitchenTicket": true}', '2026-12-04 23:14:25.122+00') ON CONFLICT DO NOTHING;


--
-- Data for Name: menu_items; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.menu_items (id, name_burmese, name_english, name_thai, price, taste_profile, category, image_url, description, sensitive_ingredients, is_active, is_regular, created_at, is_combo, is_vegan, quick_note_ids, aliases, requires_addon, tags, requires_stock_check, archived_at) VALUES
	('00000000-0000-0000-0000-0000000e0001', 'Unrecorded extra (before 2026-12)', 'Unrecorded extra (before 2026-12)', NULL, 0.00, NULL, 'Extra', NULL, NULL, NULL, false, false, '2026-12-06 16:11:23.788461+00', false, false, '{}', '[]', false, NULL, false, '2026-12-06 16:11:23.788461+00'),
	('d659b3fa-7bd1-4fc6-8283-0cdc2a53cc68', 'ထမင်းသုပ် (ပုံမှန် )', 'Rice Salad ( Normal / Spicy )', 'ข้าวยำพม่า ( ธรรมดา / เผ็ด )', 59.00, 'Savory, Mild', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778329254193-o5ey5c.jpeg', 'Traditional simple Burmese rice salad mixed with fragrant oil and seasonings, offering a Savory, Mild taste.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{c10b3806-12f0-42bd-9636-b6dcbad9d7ec,0a52975f-17a7-4b19-9640-97bf5323186b,21b6fec6-0e19-4045-80cc-d17f545aca7c,f6ffb6da-8920-40ff-9497-2da612ae287f,85d83f8d-7053-43cf-be1c-57495dee4b79}', '[]', false, '{night,day}', false, NULL),
	('b019db12-219c-4981-bc0a-e2d748167c83', 'ငါးဖယ်သုပ်', 'Fish Cake Salad', 'ยำปลากราย', 69.00, 'Savory, Spicy', 'Salad', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786036053703-kfu0bk.jpg', 'Fish cake mixed with vegetables and seasonings, resulting in a Savory and Spicy salad.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{85d83f8d-7053-43cf-be1c-57495dee4b79,76a0986e-e296-418e-899c-0c084cf3d496,326eb347-3dff-4f36-b2af-9164d348040f,0a52975f-17a7-4b19-9640-97bf5323186b,21b6fec6-0e19-4045-80cc-d17f545aca7c,638f53d3-07b2-4dfa-868d-19b7af64ddbb,59c5eb6a-b852-4253-9321-a9f1ec5b7541}', '[]', false, '{night,day,recommend}', false, NULL),
	('26730903-2ff9-4d6d-87c9-5ca1663fdf32', 'ထမင်း', 'Rice', '-', 10.00, 'Neutral', 'Extra', '', 'Plain steamed rice.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{}', '[]', false, '{night,day}', false, NULL),
	('107f137a-0575-40f3-9371-0e297cf4e3a6', 'ကျောက်ပွင့်သုပ် ', 'Snow Fungus Salad', '', 49.00, '', 'Salad', '', '', '{}', true, true, '2026-03-20 05:59:04.881541+00', false, true, '{0a52975f-17a7-4b19-9640-97bf5323186b,b6df3418-4dad-4ed8-8fef-f02d8258f5c1,85d83f8d-7053-43cf-be1c-57495dee4b79,21b6fec6-0e19-4045-80cc-d17f545aca7c,76a0986e-e296-418e-899c-0c084cf3d496,638f53d3-07b2-4dfa-868d-19b7af64ddbb,0a41707f-ff64-44f8-a118-92a6c02430dd,a271b445-060c-4d5b-955a-bdadede014dd,59c5eb6a-b852-4253-9321-a9f1ec5b7541}', '[]', false, '{night,day}', false, NULL),
	('69abc4d2-f00f-41d2-9d71-17cacff6b3f1', 'ဆီစမ်းဝက်ကြော်', 'Peanut Oil Rice with Fried pork', '', 69.00, '', 'Rice', '', '', '{}', true, true, '2026-09-29 11:52:38.89485+00', false, false, '{7557b8a3-7f56-4c18-baf9-0214e091f5cd}', '[]', false, '{night,day}', false, NULL),
	('9c2ebf73-ca09-4ee0-8e39-3f328c9d4a68', 'အရမ်းစပ် ထမင်း', 'Chicken Spicy Rice', '', 129.00, '', 'Rice', '', 'အရမ်းစပ် + ဇီဖျော်ရည် ', '{}', true, true, '2026-12-01 04:37:08.744187+00', false, false, '{3249453a-8392-47dc-b691-ef4919445816}', '["အရမ်းစပ် + ဇီးဖျော်ရည်"]', false, '{day,night,new}', false, NULL),
	('04979553-eee1-4374-868f-181b4b2b9460', 'ထမင်း + ကြက်သားသုပ်', 'Rice + chicken salad', '', 69.00, '', 'Rice', '', '', '{}', true, true, '2026-05-09 12:37:08.200695+00', false, false, '{326eb347-3dff-4f36-b2af-9164d348040f,85d83f8d-7053-43cf-be1c-57495dee4b79,638f53d3-07b2-4dfa-868d-19b7af64ddbb,0a41707f-ff64-44f8-a118-92a6c02430dd,59c5eb6a-b852-4253-9321-a9f1ec5b7541,21b6fec6-0e19-4045-80cc-d17f545aca7c}', '[]', false, '{night,day}', false, NULL),
	('37e5fb1c-4879-45cc-b9b4-8e90cb782711', 'ပဲပြုတ်ထမင်းကြော်', 'Steamed Pea Fried', '', 69.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778410164894-il6we.jpeg', '', '{}', true, true, '2026-05-09 12:34:57.592607+00', false, false, '{7557b8a3-7f56-4c18-baf9-0214e091f5cd,59c5eb6a-b852-4253-9321-a9f1ec5b7541,326eb347-3dff-4f36-b2af-9164d348040f}', '[]', false, '{day}', false, NULL),
	('061684b8-1939-467a-a3e1-51ffbc4b4e6a', 'ဖက်တီး (ဝက်ကြော်) ', 'Phat Tee Pork', '', 99.00, '', 'Rice', '', '', '{}', true, true, '2026-09-16 03:13:45.276718+00', false, false, '{7557b8a3-7f56-4c18-baf9-0214e091f5cd,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,a128bad5-cd26-4bd9-b302-f98b8814fd7e,8925927c-39cb-4dd6-883d-4af486bf5be0,7346d639-40c2-480f-a1e2-a89e705fbdbb,c7d88707-39e1-4297-8ccd-d69e2a8330d9,b8808c69-2b03-41e1-b727-a2fc66fa6fc4}', '[]', false, '{night,day,recommend,best-seller,signature,must-try}', false, NULL),
	('ce0cff91-ff01-437e-911f-44795a72ebbe', 'ကြက်ပေါင်းဆီချက်', ' Steamed Chicken Garlic noodle', '', 79.00, '', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786036178711-3cify6.jpg', '', '{}', true, true, '2026-05-09 12:05:15.416229+00', false, false, '{b6df3418-4dad-4ed8-8fef-f02d8258f5c1,59c5eb6a-b852-4253-9321-a9f1ec5b7541,2fb61546-5545-412a-818c-356b6e0e851a,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,326eb347-3dff-4f36-b2af-9164d348040f}', '[]', false, '{day,recommend}', false, NULL),
	('9911ffce-a5d0-4de5-a571-fe1201e8e896', 'မုန့်ဖက်သုပ် (မြန်မာ)', 'Rice vermicelli salad ( Burmese )', 'ขนมจีนยำพม่า', 59.00, 'Refreshing, Savory', 'Noodles', 'https://i.pinimg.com/736x/b8/c7/ac/b8c7acd412b3e2e284393d1ca62ed848.jpg', 'Traditional Burmese rice vermicelli salad, offering a Refreshing and Savory flavor mixed with vegetables and spices.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{dbb19569-8abb-4a3d-9bc5-2552c793ed39,6cfcf6fa-804d-4e98-8e89-b10f69dc8a88,21b6fec6-0e19-4045-80cc-d17f545aca7c,85d83f8d-7053-43cf-be1c-57495dee4b79,326eb347-3dff-4f36-b2af-9164d348040f,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440}', '[]', false, '{day,night}', false, NULL),
	('6d143830-b8c7-4c39-8e2a-630b397eda55', 'ရှမ်းခေါက်ဆွဲ (အသုပ် )', 'Shan Noodles ( Dry / Soup )', 'ข้าวซอยไทยใหญ่ (แห้ง / ซุป)', 59.00, 'Savory, Tangy', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786035844050-ixhepv.jpg', 'A popular traditional Shan dish made with noodles, chicken, tomatoes, and peanuts, offering a Savory, Tangy taste.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{76a0986e-e296-418e-899c-0c084cf3d496,b6df3418-4dad-4ed8-8fef-f02d8258f5c1,21b6fec6-0e19-4045-80cc-d17f545aca7c,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,326eb347-3dff-4f36-b2af-9164d348040f,148e89be-3376-474e-b5b2-2e534005f4fb}', '[]', false, '{day,best-seller,signature,must-try}', false, NULL),
	('1c03c204-fc44-4872-91cc-fa0ac0a56e95', 'အုန်းနို့ခေါက်ဆွဲ', 'Coconut Milk Noodle', '', 79.00, '', 'Noodles', '', '', '{}', true, true, '2026-05-04 13:50:04.180639+00', false, false, '{dbb19569-8abb-4a3d-9bc5-2552c793ed39,6cfcf6fa-804d-4e98-8e89-b10f69dc8a88,f91d748f-400e-43a7-9777-88a52ceece7c,0a41707f-ff64-44f8-a118-92a6c02430dd,638f53d3-07b2-4dfa-868d-19b7af64ddbb,a271b445-060c-4d5b-955a-bdadede014dd}', '[]', false, '{must-try,day}', true, NULL),
	('f0a06814-9038-45a5-a777-d5b4a50ed44f', 'ထမင်းကြော်လိုက်ပွဲ', 'Fried Rice Extra', '', 40.00, '', 'Extra', '', '', '{}', true, true, '2026-08-15 10:19:30.633076+00', false, false, '{}', '[]', false, '{day}', false, NULL),
	('63f2bbe4-d013-474c-8bee-7d6651d39b7b', 'လိုက်ပွဲအနှစ်ဆမ်း', 'Rice topped with Gravy', '', 30.00, '', 'Extra', '', '', '{}', true, true, '2026-07-29 07:51:08.477363+00', false, false, '{}', '[]', false, '{night}', false, NULL),
	('ae82cb69-ff98-4768-8e25-693d54aecabf', 'Extra ဝက်ကြော်', 'Fried pork', '', 59.00, '', 'Extra', '', '', '{}', true, true, '2026-11-18 04:06:41.129146+00', false, false, '{}', '[]', false, '{}', false, NULL),
	('b9cab5bb-0943-4607-a297-c9411a4f5845', 'မုန့်ဟင်းခါးဟင်းရည်', 'Mohinga Soup', '', 20.00, '', 'Extra', '', '', '{}', true, true, '2026-05-25 04:21:34.478072+00', false, false, '{5079b123-3e0c-45a4-a547-362150b29cb7}', '[]', false, NULL, true, NULL),
	('570689b0-4003-4a17-9d0a-deb625f9d51d', 'ဝက်ကြော်', 'Fried pork', '', 90.00, '', 'Extra', '', '', '{}', true, true, '2026-09-16 05:48:11.096359+00', false, false, '{}', '[]', false, '{}', false, NULL),
	('276503d8-38af-4103-8592-d1628ec5563f', 'အားလူးချဉ်စပ်', 'Sour and spicy potato ', '', 40.00, '', 'Extra', '', '', '{}', true, true, '2026-05-09 12:50:02.170809+00', false, false, '{}', '[]', false, '{night,day}', false, NULL),
	('eee4d68d-e504-4c2a-955a-7ff047d715b8', 'ဆီချက်ခေါက်ဆွဲ ', 'Garlic oil noodle', '', 59.00, '', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786036024343-maivqv.jpg', '', '{}', true, true, '2026-05-09 12:00:48.603644+00', false, false, '{59c5eb6a-b852-4253-9321-a9f1ec5b7541,326eb347-3dff-4f36-b2af-9164d348040f,b6df3418-4dad-4ed8-8fef-f02d8258f5c1,2fb61546-5545-412a-818c-356b6e0e851a,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,148e89be-3376-474e-b5b2-2e534005f4fb}', '[]', false, '{day}', false, NULL),
	('17a3925f-264f-471b-ac97-552094396baf', 'ကြက်သားသုပ်', 'Chicken salad', '', 59.00, '', 'Salad', '', '', '{}', true, true, '2026-05-09 12:39:17.763642+00', false, false, '{326eb347-3dff-4f36-b2af-9164d348040f,59c5eb6a-b852-4253-9321-a9f1ec5b7541,638f53d3-07b2-4dfa-868d-19b7af64ddbb,0a41707f-ff64-44f8-a118-92a6c02430dd,21b6fec6-0e19-4045-80cc-d17f545aca7c,76a0986e-e296-418e-899c-0c084cf3d496,85d83f8d-7053-43cf-be1c-57495dee4b79}', '[]', false, '{night,day}', false, NULL),
	('caa8c6df-a181-4e86-b2b0-43fa94de66c4', 'Special မွှေကြော်', 'Special Omelette', '-', 20.00, 'Savory', 'Extra', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778573739136-cwlb1d.jpeg', 'Special Burmese-style omelette.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{}', '[]', false, '{night,day}', false, NULL),
	('34cc858b-f6d4-42e9-ad40-e7fe4f07d71e', 'ဖက်ထုတ်ဆီချက်', 'Garlic oil dumplings ', '', 69.00, '', 'Noodles', '', '', '{}', true, true, '2026-05-09 12:14:50.895432+00', false, false, '{59c5eb6a-b852-4253-9321-a9f1ec5b7541,326eb347-3dff-4f36-b2af-9164d348040f,58a47ea7-99f4-4ab2-b7de-489d82a17bbe}', '[]', false, NULL, false, NULL),
	('db66b1f9-d381-4803-aaae-a0da6471b89e', 'လက်ဖက်ရည်', 'Burmese tea', '', 35.00, '', 'Drink', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778412087222-i8l5kf.jpeg', '', '{}', true, true, '2026-03-20 05:39:39.757145+00', false, false, '{c162ac0e-51be-4b0a-b255-e9cc5f29860e}', '[]', false, '{night,signature,best-seller,day}', false, NULL),
	('d462d62c-090e-4077-9c4e-7bf245184067', 'ထမင်းသုပ် (အစပ်)', 'Spicy rice salad', '', 59.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778572981128-e1yaa.png', '', '{}', true, true, '2026-05-11 14:40:08.873488+00', false, false, '{7557b8a3-7f56-4c18-baf9-0214e091f5cd,326eb347-3dff-4f36-b2af-9164d348040f,85d83f8d-7053-43cf-be1c-57495dee4b79,59c5eb6a-b852-4253-9321-a9f1ec5b7541,21b6fec6-0e19-4045-80cc-d17f545aca7c,f6ffb6da-8920-40ff-9497-2da612ae287f}', '[]', false, '{night,day}', false, NULL),
	('81c099ca-e564-4e0a-9bda-40e0c74f5d88', 'လက်ဖက်ထမင်း', 'Laphat Rice Salad', 'ข้าวยำลภัท', 69.00, 'Savory, Tangy, Slightly Bitter', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786036008869-zd1eot.jpg', 'Rice mixed with fermented tea leaves, beans, and various toppings, offering a Savory, Tangy, Slightly Bitter flavor.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{85d83f8d-7053-43cf-be1c-57495dee4b79,326eb347-3dff-4f36-b2af-9164d348040f,f6ffb6da-8920-40ff-9497-2da612ae287f,a271b445-060c-4d5b-955a-bdadede014dd}', '[]', false, '{night,day}', false, NULL),
	('5b0a6035-c1a5-4499-9cbd-59bb989ff4dc', 'ရှမ်းခေါက်ဆွဲ (အရည်) ', 'Shan noodle', '', 59.00, '', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786035824111-8wgt2t.jpg', '', '{}', true, true, '2026-05-11 14:55:17.994611+00', false, false, '{b6df3418-4dad-4ed8-8fef-f02d8258f5c1,76a0986e-e296-418e-899c-0c084cf3d496,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,148e89be-3376-474e-b5b2-2e534005f4fb,21b6fec6-0e19-4045-80cc-d17f545aca7c,c10b3806-12f0-42bd-9636-b6dcbad9d7ec,326eb347-3dff-4f36-b2af-9164d348040f,59c5eb6a-b852-4253-9321-a9f1ec5b7541}', '[]', false, '{day}', false, NULL),
	('27fe6f8b-83a2-4d53-abe2-a4b96a783172', 'ဇီးဖျော်ရည်', 'Plum Juice', 'น้ำพลัม', 35.00, 'Sweet and Sour, Refreshing', 'Drink', '', 'A Sweet and Sour, Refreshing plum flavored drink.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{c10b3806-12f0-42bd-9636-b6dcbad9d7ec,85d83f8d-7053-43cf-be1c-57495dee4b79,f3380292-a6fe-4692-9598-5cdcdba33484}', '[]', false, '{night,day,best-seller,recommend}', false, NULL),
	('ee5c4730-26cf-40c8-b00c-e0f23ab2b688', 'နို့သစ်ခွ ဖျော်ရည်', 'Melon Milk', 'น้ำนมเมลอน', 35.00, 'Sweet, Creamy', 'Drink', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778412010089-0wiibf.jpeg', 'A Sweet and Creamy drink made with melon essence and milk.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{c10b3806-12f0-42bd-9636-b6dcbad9d7ec,f3380292-a6fe-4692-9598-5cdcdba33484}', '[]', false, '{night,day}', false, NULL),
	('0874852c-0770-430c-8fd1-736b9c447386', 'ကြက်ဥမွေကြော်', 'Omelette', '-', 15.00, 'Savory', 'Extra', '', 'Basic Burmese omelette.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{}', '[]', false, '{night,day}', false, NULL),
	('93bb53a6-5c59-4ac9-9daa-3b19b2fa21cd', 'စမူစာပိုထည့်', 'Extra Samosa', '', 15.00, '', 'Extra', '', '', '{}', true, true, '2026-08-15 12:49:21.997985+00', false, false, '{}', '[]', false, '{night,day}', false, NULL),
	('cbf88a5d-e211-46a2-90fc-b319dbcb65b1', 'ထမင်းဆီဆမ်း', 'Peanut oil ric', '', 20.00, '', 'Extra', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778574211193-phodl.png', '', '{}', true, true, '2026-05-09 12:46:56.786111+00', false, false, '{59c5eb6a-b852-4253-9321-a9f1ec5b7541,326eb347-3dff-4f36-b2af-9164d348040f}', '[]', false, '{night,day}', false, NULL),
	('9a92d735-5c2d-44ce-a88d-fd1adc9dfd2a', 'တို့ဖူးနွေး', 'Warm Tofu noodle', '', 79.00, '', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786035888170-798skq.jpg', '', '{}', true, true, '2026-05-09 11:54:17.869983+00', false, false, '{b6df3418-4dad-4ed8-8fef-f02d8258f5c1,148e89be-3376-474e-b5b2-2e534005f4fb,21b6fec6-0e19-4045-80cc-d17f545aca7c,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,d60efb6c-98a7-4254-8edf-7c9612f0b512}', '[]', false, '{day,recommend}', false, NULL),
	('c233eb8e-86e7-4ecd-a224-a498901d2a4a', 'မုန့်ဖတ် ပိုထည့်', 'Extra Rice Noodles ', '', 20.00, '', 'Extra', '', '', '{}', true, true, '2026-12-03 08:08:35.185459+00', false, false, '{}', '[]', false, '{}', false, NULL),
	('01adaade-2915-4b78-adac-a69ae98eef29', 'ပဲအီကြာ', 'Doughstick with Chickpea ', '', 59.00, '', 'Snack', '', '', '{}', true, true, '2026-05-10 11:10:30.839034+00', false, false, '{2fb61546-5545-412a-818c-356b6e0e851a}', '[]', false, NULL, true, NULL),
	('a20bf5b9-de0b-49e0-9575-3bfc267d70ad', 'နေအရမ်းပူတာပဲ', 'Energy soda ', '', 35.00, '', 'Drink', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786036257029-8vg907.jpg', '', '{}', true, true, '2026-03-20 05:45:07.973976+00', false, false, '{85d83f8d-7053-43cf-be1c-57495dee4b79,c10b3806-12f0-42bd-9636-b6dcbad9d7ec,f3380292-a6fe-4692-9598-5cdcdba33484,a271b445-060c-4d5b-955a-bdadede014dd}', '[]', false, '{night,day,recommend}', false, NULL),
	('58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', 'ဇလုံ(ခရမ်းချဉ်သီး)', 'Rice with Fish Tomato Paste', '-', 40.00, 'Savory, Tangy, Slightly Spicy', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778572018542-5dpe6y.jpeg', 'A paste cooked with tomatoes and fish paste, creating a Savory, Tangy, Slightly Spicy flavor.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,326eb347-3dff-4f36-b2af-9164d348040f,7346d639-40c2-480f-a1e2-a89e705fbdbb}', '[]', false, '{night,day,recommend}', false, NULL),
	('f0cd38f1-8f06-4a57-8047-63def2052a33', 'ကြက်ပေါင်လုံးကြော်', 'Giant chicken ', '', 70.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1779335351766-mhcrp3m.jpeg', '', '{}', false, true, '2026-05-21 03:46:38.649587+00', false, false, '{}', '[]', false, NULL, false, '2026-12-06 16:11:23.837589+00'),
	('be746cdf-6994-4c17-9f81-863d6e9aebb9', 'နန်းကြီးသုပ်', 'Burmese Spaghetti', 'สปาเก็ตตี้พม่า', 69.00, 'Rich, Savory', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778326314619-z854q.jpeg', 'Thick rice noodles well mixed with chicken curry, creating a Rich and Savory flavor.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{148e89be-3376-474e-b5b2-2e534005f4fb,326eb347-3dff-4f36-b2af-9164d348040f,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,21b6fec6-0e19-4045-80cc-d17f545aca7c,85d83f8d-7053-43cf-be1c-57495dee4b79}', '[]', false, '{night,day,signature,recommend}', false, NULL),
	('3e18c22e-de84-4762-9866-d3b70043ad4f', 'ဆေးဘဲဥသုပ်', 'Century Egg Salad', 'สลัดไข่เยี่ยวม้า', 69.00, 'Savory, Tangy, Spicy', 'Salad', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778410210102-0qbg7j.jpeg', 'Century eggs mixed with seasonings and toppings, resulting in a Savory, Tangy, and Spicy salad.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{76a0986e-e296-418e-899c-0c084cf3d496,85d83f8d-7053-43cf-be1c-57495dee4b79,21b6fec6-0e19-4045-80cc-d17f545aca7c,326eb347-3dff-4f36-b2af-9164d348040f,638f53d3-07b2-4dfa-868d-19b7af64ddbb,59c5eb6a-b852-4253-9321-a9f1ec5b7541}', '[]', false, '{night,day}', false, NULL),
	('0c09c74d-f978-4f15-b928-ebcab71e1226', 'လက်ဖက်သုပ်', 'Tea Leaf Salad', 'สลัดใบชา', 59.00, 'Savory, Tangy, Slightly Bitter', 'Salad', '', 'Traditional Burmese tea leaf salad mixed with beans and toppings, offering a Savory, Tangy, Slightly Bitter flavor.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{59c5eb6a-b852-4253-9321-a9f1ec5b7541,76a0986e-e296-418e-899c-0c084cf3d496,85d83f8d-7053-43cf-be1c-57495dee4b79,21b6fec6-0e19-4045-80cc-d17f545aca7c,0a41707f-ff64-44f8-a118-92a6c02430dd,638f53d3-07b2-4dfa-868d-19b7af64ddbb}', '[]', false, '{night,day,popular}', false, NULL),
	('95a6f7d5-f4b3-46a5-bfa1-b45ed2bdbeb3', 'ဆီစမ်း ကြက်ပေါင်', 'Peanut Oil Rice + fried drumstick', 'ข้าวยำน้ำ + ปีกไก่ทอด', 59.00, 'Savory, Crispy', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778574407043-tme73o.jpeg', 'Rice drizzled with garlic oil, served with a Savory, Crispy fried chicken drumstick.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{59c5eb6a-b852-4253-9321-a9f1ec5b7541,7557b8a3-7f56-4c18-baf9-0214e091f5cd,326eb347-3dff-4f36-b2af-9164d348040f,b8808c69-2b03-41e1-b727-a2fc66fa6fc4}', '[]', false, '{night,day}', false, NULL),
	('2565588c-aa5f-48fc-b40f-32987dc295eb', 'ဇီး soda', 'Plum Soda ', '', 40.00, '', 'Drink', '', '', '{}', true, true, '2026-03-20 05:44:31.120293+00', false, false, '{85d83f8d-7053-43cf-be1c-57495dee4b79,c10b3806-12f0-42bd-9636-b6dcbad9d7ec,f3380292-a6fe-4692-9598-5cdcdba33484}', '[]', false, '{night,day}', false, NULL),
	('5291abcb-cf59-46c9-b22d-0e30689faace', 'Giant ကြက်ပေါင်', 'Fried gigantic ', '', 70.00, '', 'Extra', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778411566035-foa9oc.jpeg', '', '{}', true, true, '2026-05-09 12:48:47.479153+00', false, false, '{b8808c69-2b03-41e1-b727-a2fc66fa6fc4}', '[]', false, NULL, true, NULL),
	('5bc68ec6-9220-49d6-8ee4-43711a140298', 'ပဲကြော်', 'Bean fried ', '', 10.00, '', 'Extra', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778573893262-t93i4.jpeg', '', '{}', true, true, '2026-03-20 03:56:37.427457+00', false, false, '{}', '[]', false, '{day,night}', false, NULL),
	('120d5677-7fb4-4589-8b8d-5899a079ce94', 'ကြက်ဥကြော်', 'Fried Egg', '-', 10.00, 'Savory', 'Extra', '', 'Fried egg side dish.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{f6ffb6da-8920-40ff-9497-2da612ae287f,326eb347-3dff-4f36-b2af-9164d348040f}', '[]', false, '{night,day}', false, NULL),
	('5e04fc42-5278-4dbb-85b6-630b28488c47', 'ငါးဖယ်', 'Fish cake ', '', 10.00, '', 'Extra', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778573842369-ifq37.jpeg', '', '{}', true, true, '2026-03-20 03:57:58.462993+00', false, false, '{}', '[]', false, '{night,day}', false, NULL),
	('a8554531-44b7-4cfd-83b5-1e587d27cc33', 'အိုးကြက်ဥ', 'Egg', '', 10.00, '', 'Extra', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778573935450-vjepv.jpeg', '', '{}', true, true, '2026-03-20 03:58:32.101303+00', false, false, '{}', '[]', false, '{day,night}', false, NULL),
	('d44b45dd-7175-4064-85fc-ac41d11d3f9c', 'ဖက်ထုပ်ကြော်', 'Fried Dumplings ', '', 59.00, '', 'Snack', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786188938405-0ozl3w.jpg', '', '{}', true, true, '2026-05-10 11:18:19.899378+00', false, false, '{}', '[]', false, '{night,day}', false, NULL),
	('dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 'ကြက်ပေါင်ကြော်', 'Fried drumsticks ', '', 30.00, '', 'Extra', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778511904392-g58d36.jpeg', '', '{}', true, true, '2026-05-09 12:49:23.085125+00', false, false, '{b8808c69-2b03-41e1-b727-a2fc66fa6fc4}', '[]', false, '{night,day}', true, NULL),
	('65a15a22-2c5c-4aee-a154-610e971cea35', 'စမူဆာသုပ်', 'Samosa salad', '', 69.00, '', 'Salad', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786357245171-bei0pq.jpg', '', '{}', true, true, '2026-08-10 10:20:24.359583+00', false, false, '{}', '[]', false, '{night,day,recommend}', false, NULL),
	('cff0a614-a8fe-4940-a683-699916229049', 'ပဲပြုတ်ထမင်းစီဆမ်း', 'Steamed Pea Rice', 'ข้าวยำถั่วเหลือง', 69.00, 'Mild, Savory', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778330017114-611hwk.jpeg', 'Peanut oil rice mixed with steamed beans, resulting in a Mild, Savory dish.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{59c5eb6a-b852-4253-9321-a9f1ec5b7541,7557b8a3-7f56-4c18-baf9-0214e091f5cd,326eb347-3dff-4f36-b2af-9164d348040f,f6ffb6da-8920-40ff-9497-2da612ae287f}', '[]', false, '{night,day,recommend}', false, NULL),
	('29f747fe-e697-4a4a-8947-26402df84483', 'ဇလုံ(ချဉ်ပေါင်)', 'Rice with Roselle Leaves Paste', '-', 40.00, 'Sour, Savory', 'Rice', '', 'Roselle leaves paste, offering a Sour and Savory taste.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,326eb347-3dff-4f36-b2af-9164d348040f,7346d639-40c2-480f-a1e2-a89e705fbdbb}', '[]', false, '{night,day,recommend,popular}', false, NULL),
	('d6d57283-223b-4020-aa3c-583c3a781fcc', 'ဖက်ထုတ်ကော်ရည်', 'Dumplings in thick gravy', '', 79.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778573597136-qz41yu.png', '', '{}', false, true, '2026-05-09 12:19:08.102003+00', false, false, '{4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,148e89be-3376-474e-b5b2-2e534005f4fb}', '[]', false, '{}', false, '2026-12-06 16:11:23.837589+00'),
	('10a887b2-69d6-4720-b1cd-2509df95dd9b', 'ဖက်တီး ( ကြက်ဥမွှေကြော် )', 'Fatty ( Omelette )', '', 99.00, '', 'Rice', '', '', '{}', false, true, '2026-05-29 10:20:15.17883+00', false, false, '{}', '[]', false, '{night,day}', false, '2026-12-06 16:11:23.837589+00'),
	('31bb4b20-40f6-4588-9ec6-a3d7887e9ece', 'ကြက်သွန်ကြော်', 'Onion Fritters ', '', 10.00, '', 'Extra', '', '', '{}', true, true, '2026-10-06 05:26:41.056124+00', false, false, '{}', '[]', false, '{day,night}', false, NULL),
	('7377916b-0a9c-4265-b74f-adffb3829df7', 'ထမင်းကြော် (အလွတ်)', 'Night Fried Rice', '', 40.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786542483176-s6i4z.jpg', '', '{}', true, true, '2026-08-12 13:36:42.204122+00', false, false, '{}', '[]', false, '{day}', false, NULL),
	('a0630752-2ee4-47dd-be7b-d4b640c403ab', 'ထမင်း + အကြော် ', 'Rice with assorted fritters', '', 69.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786357013100-ll3jt.jpg', '', '{}', true, true, '2026-08-10 10:16:25.970777+00', false, false, '{}', '[]', false, '{night,recommend}', false, NULL),
	('531afd6e-4c2a-4720-920e-9b1c2f89fbc6', 'အကြော်စုံ', 'Burmese Assorted Fries', '', 89.00, '', 'Snack', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786356960282-9dmnee.jpg', '', '{}', true, true, '2026-08-10 10:15:07.73064+00', false, false, '{4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440}', '[]', false, '{night}', false, NULL),
	('328990a4-93e6-41ad-8c40-4e1868740a6c', 'ဘူသီးကြော် ', 'Ground', '', 10.00, '', 'Extra', '', '', '{}', true, true, '2026-10-06 05:26:13.870508+00', false, false, '{}', '[]', false, '{day,night}', false, NULL),
	('6bacad78-3622-4d28-b882-7ce41b5a6389', 'အီကြာကွေး ( Topping )', 'Fried dough ( Topping )', '', 10.00, '', 'Extra', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778572714963-c4xchi.jpeg', '', '{}', true, true, '2026-05-11 15:49:13.029923+00', false, false, '{4c4d869a-3665-4dfa-ac7a-ad0259415212}', '[]', false, '{day}', false, NULL),
	('76297e08-9297-4b3e-9ed0-364f3fe22786', 'စမူဆာကြော်', 'Samosa', '', 59.00, '', 'Snack', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786357323511-bx74sb.jpg', '', '{}', true, true, '2026-08-10 10:21:36.862361+00', false, false, '{}', '[]', false, '{night}', false, NULL),
	('54e1fa7e-62df-42fb-8f47-2a1d7a1b0045', 'မုန့်ဟင်းခါး (လက်ဆောင်ပွဲ) ', 'Free Mote Hnin Gar', '', 0.00, '', 'Noodles', '', '', '{}', true, true, '2026-10-18 16:16:39.054374+00', false, false, '{}', '[]', false, '{night}', false, NULL),
	('ed70bd0b-b979-40ba-a903-81ddf4c6926a', 'မုန့်ဖက်သုပ် (ရခိုင်သုပ်)', 'Rice vermicelli salad ( Rakhine )', 'ขนมจีนยำยะไข่', 69.00, 'Spicy, Hot, Sour', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786542554501-l8mz6.jpg', 'Spicy Rakhine rice vermicelli salad, known for its Spicy, Hot, and Sour profile.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{dbb19569-8abb-4a3d-9bc5-2552c793ed39,6cfcf6fa-804d-4e98-8e89-b10f69dc8a88,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,326eb347-3dff-4f36-b2af-9164d348040f,21b6fec6-0e19-4045-80cc-d17f545aca7c,85d83f8d-7053-43cf-be1c-57495dee4b79}', '[]', false, '{day}', true, NULL),
	('f849c327-677d-4286-8aea-516188d896b4', 'ဖက်တီး (ကြက်) ', 'Phat Tee Hta Min', '', 99.00, '', 'Rice', '', '', '{}', true, true, '2026-05-11 14:14:11.947314+00', false, false, '{7557b8a3-7f56-4c18-baf9-0214e091f5cd,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,c7d88707-39e1-4297-8ccd-d69e2a8330d9,7346d639-40c2-480f-a1e2-a89e705fbdbb,b8808c69-2b03-41e1-b727-a2fc66fa6fc4,8925927c-39cb-4dd6-883d-4af486bf5be0,a128bad5-cd26-4bd9-b302-f98b8814fd7e}', '[]', false, '{night,day,best-seller,signature,must-try}', false, NULL),
	('81701883-202e-45df-a16f-107bffb74ec3', 'ကြက်ဥပြုတ်', 'Boiled egg', '', 10.00, '', 'Extra', '', '', '{}', true, true, '2026-10-07 08:06:33.759625+00', false, false, '{}', '[]', false, '{day}', true, NULL),
	('4eb3e74c-ad04-4edf-95c5-47ef22266497', 'Shal Phyoke မုန့်ဟင်းခါး', 'Shal Phyoke Mohinga', 'Shal Phyoke โหมะน์ฮี่นก้า', 119.00, 'Creamy, Savory', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786035934138-utnv5f.jpg', 'A big bowl of Mohinga but it''s Shal Phyoke size.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{6cfcf6fa-804d-4e98-8e89-b10f69dc8a88,dbb19569-8abb-4a3d-9bc5-2552c793ed39,a555ea31-29db-466f-a60a-297c03bd5a86,85d83f8d-7053-43cf-be1c-57495dee4b79,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,5079b123-3e0c-45a4-a547-362150b29cb7}', '[]', false, '{day,night}', false, NULL),
	('d264f33c-f86e-463f-be92-cdfe24f66c5d', 'ဖက်တီး (ကြက်ပေါင် 2တုံး) ', 'Phat Tee ( 2 x Fried Drumsticks )', '', 99.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786261744698-p8pr6.jpg', '', '{}', true, true, '2026-08-09 07:48:43.779069+00', false, false, '{c7d88707-39e1-4297-8ccd-d69e2a8330d9,7557b8a3-7f56-4c18-baf9-0214e091f5cd,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,8925927c-39cb-4dd6-883d-4af486bf5be0,a128bad5-cd26-4bd9-b302-f98b8814fd7e,b8808c69-2b03-41e1-b727-a2fc66fa6fc4}', '[]', false, '{night,day,recommend,best-seller,signature,must-try}', false, NULL),
	('e1e59462-1b64-4788-9e14-e7dbec525411', 'အီကြာကွေး', 'Burmese fried dough', '', 25.00, '', 'Snack', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778510792308-348ksm.jpeg', '', '{}', true, true, '2026-05-11 14:43:36.162357+00', false, false, '{4c4d869a-3665-4dfa-ac7a-ad0259415212}', '[]', false, '{day}', true, NULL),
	('4f2b93b3-57da-4ac0-a817-905e5df2a7f1', 'မုန့်ဟင်းခါး (ပွဲသေး)', 'Mohinga ( Small )', 'โหมะน์ฮี่นก้า (เล็ก)', 59.00, 'Creamy, Savory', 'Noodles', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778410141197-blx1op.png', 'Small size of traditional Burmese fish noodle soup, offering a Creamy, Savory flavor from the fish and lentil paste.', '{}', true, true, '2025-12-03 18:22:45.151079+00', false, false, '{4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,a271b445-060c-4d5b-955a-bdadede014dd,326eb347-3dff-4f36-b2af-9164d348040f,0a41707f-ff64-44f8-a118-92a6c02430dd,5079b123-3e0c-45a4-a547-362150b29cb7}', '[]', false, '{day,night,recommend,signature,popular,must-try}', true, NULL),
	('5d370608-4dc5-42fb-8b57-3520182110fa', 'ဖက်တီး(ဝက်အူ)', 'Fatty Rice ( Pork Intestines Curry )', '', 99.00, '', 'Rice', '', '', '{}', false, true, '2026-08-27 13:54:32.496152+00', false, false, '{c7d88707-39e1-4297-8ccd-d69e2a8330d9,59c5eb6a-b852-4253-9321-a9f1ec5b7541,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,7346d639-40c2-480f-a1e2-a89e705fbdbb,b8808c69-2b03-41e1-b727-a2fc66fa6fc4}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('0c5d66a1-1788-42d1-9718-3b878c0711c3', 'ပဲပြုတ် ( Topping )', 'Peanut', '', 15.00, '', 'Rice', '', '', '{}', false, true, '2026-08-13 13:35:42.294363+00', false, false, '{}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('be9aab85-2d1a-4bd4-9481-870a603dc1a3', 'ပဲသက်သက် (အီကြာပဲ)', 'Fired beans', '', 35.00, '', 'Rice', '', '', '{}', false, true, '2026-06-11 03:31:02.062524+00', false, false, '{}', '[]', false, '{}', true, '2026-12-06 16:11:23.837589+00'),
	('9d994717-c664-4a5c-a1ce-24e8b24a4025', 'ဝက်ကလီဇာ ', 'Pork ', '', 60.00, '', 'Rice', '', '', '{}', false, true, '2026-08-17 10:07:14.902549+00', false, false, '{}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('471d8f50-a6d6-4f71-a60c-98d92f146613', 'ဖက်တီး (အမဲ) ', 'Phat Tee Beef', '', 99.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1778572764452-yadu0g.png', '', '{}', false, true, '2026-05-11 14:19:59.604528+00', false, false, '{c7d88707-39e1-4297-8ccd-d69e2a8330d9,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,7557b8a3-7f56-4c18-baf9-0214e091f5cd,7346d639-40c2-480f-a1e2-a89e705fbdbb}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('1670eee7-b173-4c10-a106-14c8ac77b1bf', 'ကော်ရည်ခေါက်ဆွဲ', 'Thick chicken noodle soup', '', 79.00, '', 'Rice', '', '', '{}', false, true, '2026-05-09 12:06:44.793244+00', false, false, '{4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440}', '[]', false, '{}', true, '2026-12-06 16:11:23.837589+00'),
	('871c7ff3-8f64-476c-8fed-4f63b2f69a78', 'ထမင်းကြော် + ဝက်ကလီစာချက် ', 'Fried rice + pork innards ', '', 69.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786357099513-3ozk5h.jpg', '', '{}', false, true, '2026-08-10 10:17:34.423184+00', false, false, '{}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('a8016275-d8b5-4114-9191-bfe52430e093', 'ကြာဇံကြော် + ဝက်ကလီဇာ', 'Rice vermicelli + pork innards', '', 79.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786357157832-v5wcgv.jpg', '', '{}', false, true, '2026-08-10 10:18:34.792853+00', false, false, '{}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('6c6eb5f7-f5f9-45c6-aa08-b6145428edf5', 'ကော်ပြန့်ကြော်', 'Fried spring rolls', '', 59.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786357277065-gc3ptb.jpg', '', '{}', false, true, '2026-08-10 10:21:02.587112+00', false, false, '{}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('348d65d9-bae6-45a3-9936-d9c82a2d1091', 'အမဲတုံးကြော်', 'Beef fried', '', 90.00, '', 'Rice', '', '', '{}', false, true, '2026-05-09 12:47:32.361364+00', false, false, '{}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('5963dbe1-073d-4f08-9dbf-e66aff9eeb9a', 'အကြော် ', 'Fired snack', '', 50.00, '', 'Rice', '', '', '{}', false, true, '2026-08-13 13:34:31.688439+00', false, false, '{}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('6ad26a59-002e-4208-a06f-f2270e69ed3b', 'ကြာဇံကြော် (အလွတ်) ', 'Fried vermicelli ', '', 59.00, '', 'Rice', 'https://wazdjgkqktpujssfnsht.supabase.co/storage/v1/object/public/menu_items/1786357191409-917vdt.jpg', '', '{}', false, true, '2026-08-10 10:19:33.29317+00', false, false, '{}', '[]', false, '{night}', false, '2026-12-06 16:11:23.837589+00'),
	('1bf70c8a-9f3e-45d4-a00f-02e6ab84619f', 'SET D', 'set D', '', 99.00, 'Combo set', 'Noodles', '', '', '{}', true, true, '2026-06-06 01:17:53.270087+00', true, false, '{}', '[]', false, '{day}', false, NULL),
	('db6e0aaf-a186-4dc4-a458-502ab53f4ac1', 'SET C', 'SET C', '', 99.00, 'Combo set', 'Rice', '', '', '{}', true, true, '2026-06-05 04:53:46.167671+00', true, false, '{c162ac0e-51be-4b0a-b255-e9cc5f29860e,326eb347-3dff-4f36-b2af-9164d348040f,21b6fec6-0e19-4045-80cc-d17f545aca7c}', '[]', false, '{day}', false, NULL),
	('d1200c39-bf95-4325-949a-5d1b9bb64dc1', 'SET A', 'SET A', '', 99.00, 'Combo set', 'Noodles', '', '', '{}', true, true, '2026-06-05 04:45:38.457929+00', true, false, '{d60efb6c-98a7-4254-8edf-7c9612f0b512,c162ac0e-51be-4b0a-b255-e9cc5f29860e,a271b445-060c-4d5b-955a-bdadede014dd,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440}', '[]', false, '{day}', false, NULL),
	('3f32d252-0fec-464b-ae3c-c3a560e9e592', 'SET B', 'SET B', '', 99.00, 'Combo set', 'Rice', '', '', '{}', true, true, '2026-06-05 04:49:32.50793+00', true, false, '{f71e6bbc-ab95-470f-96e1-113d670a8e92,c162ac0e-51be-4b0a-b255-e9cc5f29860e,d60efb6c-98a7-4254-8edf-7c9612f0b512,4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440,21b6fec6-0e19-4045-80cc-d17f545aca7c}', '[]', false, '{day}', true, NULL) ON CONFLICT DO NOTHING;


--
-- Combo steps: each old combo member as a one-option step (phase 4 combos).
--

WITH src AS MATERIALIZED (
  SELECT gen_random_uuid() AS step_id, v.* FROM (VALUES
	('1bf70c8a-9f3e-45d4-a00f-02e6ab84619f'::uuid, 'eee4d68d-e504-4c2a-955a-7ff047d715b8'::uuid, 1, 1),
	('1bf70c8a-9f3e-45d4-a00f-02e6ab84619f'::uuid, 'd44b45dd-7175-4064-85fc-ac41d11d3f9c'::uuid, 1, 2),
	('1bf70c8a-9f3e-45d4-a00f-02e6ab84619f'::uuid, 'db66b1f9-d381-4803-aaae-a0da6471b89e'::uuid, 1, 3),
	('db6e0aaf-a186-4dc4-a458-502ab53f4ac1'::uuid, 'd659b3fa-7bd1-4fc6-8283-0cdc2a53cc68'::uuid, 1, 1),
	('db6e0aaf-a186-4dc4-a458-502ab53f4ac1'::uuid, 'd44b45dd-7175-4064-85fc-ac41d11d3f9c'::uuid, 1, 2),
	('db6e0aaf-a186-4dc4-a458-502ab53f4ac1'::uuid, 'db66b1f9-d381-4803-aaae-a0da6471b89e'::uuid, 1, 3),
	('d1200c39-bf95-4325-949a-5d1b9bb64dc1'::uuid, '4f2b93b3-57da-4ac0-a817-905e5df2a7f1'::uuid, 1, 1),
	('d1200c39-bf95-4325-949a-5d1b9bb64dc1'::uuid, 'db66b1f9-d381-4803-aaae-a0da6471b89e'::uuid, 1, 2),
	('d1200c39-bf95-4325-949a-5d1b9bb64dc1'::uuid, '6bacad78-3622-4d28-b882-7ce41b5a6389'::uuid, 1, 3),
	('d1200c39-bf95-4325-949a-5d1b9bb64dc1'::uuid, '5bc68ec6-9220-49d6-8ee4-43711a140298'::uuid, 1, 4),
	('3f32d252-0fec-464b-ae3c-c3a560e9e592'::uuid, '29f747fe-e697-4a4a-8947-26402df84483'::uuid, 1, 1),
	('3f32d252-0fec-464b-ae3c-c3a560e9e592'::uuid, '120d5677-7fb4-4589-8b8d-5899a079ce94'::uuid, 1, 2),
	('3f32d252-0fec-464b-ae3c-c3a560e9e592'::uuid, '6bacad78-3622-4d28-b882-7ce41b5a6389'::uuid, 1, 3),
	('3f32d252-0fec-464b-ae3c-c3a560e9e592'::uuid, 'db66b1f9-d381-4803-aaae-a0da6471b89e'::uuid, 1, 4)
  ) v(combo_id, member_item_id, quantity, pos)
), steps AS (
  INSERT INTO public.combo_steps (id, combo_id, label, min_pick, max_pick, position)
  SELECT s.step_id, s.combo_id, coalesce(nullif(trim(m.name_burmese), ''), m.name_english), 1, 1, s.pos
  FROM src s JOIN public.menu_items m ON m.id = s.member_item_id
  RETURNING id
)
INSERT INTO public.combo_step_options (step_id, menu_item_id, quantity, is_default, position)
SELECT step_id, member_item_id, quantity, true, 1 FROM src WHERE step_id IN (SELECT id FROM steps);


--
-- Data for Name: menu_item_extras; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.menu_item_extras (id, menu_item_id, extra_item_id, additional_price, sort_order, is_default, max_quantity, is_active, created_at, updated_at) VALUES
	('ce2da964-c1b1-4078-a56a-40927e9d62a9', '37e5fb1c-4879-45cc-b9b4-8e90cb782711', 'dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 30.00, 0, false, 10, true, '2026-07-01 00:35:59.00203+00', '2026-07-01 00:35:59.00203+00'),
	('98a68c04-0ba2-44ad-8579-3cc97070c740', '37e5fb1c-4879-45cc-b9b4-8e90cb782711', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 10.00, 1, false, 10, true, '2026-07-01 00:36:16.549357+00', '2026-07-01 00:36:16.549357+00'),
	('6c5b5405-093d-410f-8424-2eae049f5adb', '81c099ca-e564-4e0a-9bda-40e0c74f5d88', '348d65d9-bae6-45a3-9936-d9c82a2d1091', 60.00, 2, false, 1, true, '2026-07-01 00:37:11.573645+00', '2026-07-01 00:37:11.573645+00'),
	('de11a78e-240a-4553-bf99-974ca7c74fc9', 'd659b3fa-7bd1-4fc6-8283-0cdc2a53cc68', '5291abcb-cf59-46c9-b22d-0e30689faace', 70.00, 3, false, 1, true, '2026-08-10 02:42:04.046571+00', '2026-08-10 02:42:04.046571+00'),
	('f6fbb3f8-094d-46d1-a225-1b92a91aa7cb', 'd462d62c-090e-4077-9c4e-7bf245184067', '5291abcb-cf59-46c9-b22d-0e30689faace', 70.00, 3, false, 1, true, '2026-08-10 02:42:23.533149+00', '2026-08-10 02:42:23.533149+00'),
	('beee00cc-aaf2-4b9b-864a-b20dcf9e2610', '81c099ca-e564-4e0a-9bda-40e0c74f5d88', '5291abcb-cf59-46c9-b22d-0e30689faace', 70.00, 3, false, 1, true, '2026-08-10 02:42:43.780182+00', '2026-08-10 02:42:43.780182+00'),
	('6c982ed2-dd22-4b22-a845-4a3cec243157', '7377916b-0a9c-4265-b74f-adffb3829df7', 'dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 29.00, 0, false, 1, true, '2026-08-12 13:37:15.53936+00', '2026-08-12 13:37:15.53936+00'),
	('fca9a1d2-70ea-4106-8645-675d7f34eac0', '7377916b-0a9c-4265-b74f-adffb3829df7', '348d65d9-bae6-45a3-9936-d9c82a2d1091', 59.00, 1, false, 1, true, '2026-08-12 13:37:30.730186+00', '2026-08-12 13:37:30.730186+00'),
	('dfc22f64-d62b-441f-b4c6-f40390acb84c', '4f2b93b3-57da-4ac0-a817-905e5df2a7f1', '5e04fc42-5278-4dbb-85b6-630b28488c47', 10.00, 0, false, 1, true, '2026-05-09 21:14:33.268269+00', '2026-05-09 21:14:33.268269+00'),
	('f4f4fba4-8ebd-4117-aaa2-ccc40db3d6ee', '29f747fe-e697-4a4a-8947-26402df84483', 'dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 29.00, 0, false, 10, true, '2026-05-11 11:22:05.84264+00', '2026-05-11 11:22:05.84264+00'),
	('0f0f3bc2-7438-430d-9730-44822c2a6ab9', '29f747fe-e697-4a4a-8947-26402df84483', '120d5677-7fb4-4589-8b8d-5899a079ce94', 9.00, 1, false, 10, true, '2026-05-11 11:22:18.88986+00', '2026-05-11 11:22:18.88986+00'),
	('3c4b6e1d-c8bc-4d75-bbed-440d0dce1311', '29f747fe-e697-4a4a-8947-26402df84483', '348d65d9-bae6-45a3-9936-d9c82a2d1091', 59.00, 2, false, 5, true, '2026-05-11 14:31:02.800188+00', '2026-05-11 14:31:02.800188+00'),
	('e7502462-4179-46b2-9f6f-ad3a96a644df', '29f747fe-e697-4a4a-8947-26402df84483', '0874852c-0770-430c-8fd1-736b9c447386', 14.00, 3, false, 10, true, '2026-05-11 14:31:21.576319+00', '2026-05-11 14:31:21.576319+00'),
	('891ae4b1-96cb-4724-a7d0-9ae2a12078ad', '29f747fe-e697-4a4a-8947-26402df84483', '5291abcb-cf59-46c9-b22d-0e30689faace', 59.00, 4, false, 7, true, '2026-05-11 14:31:53.178806+00', '2026-05-11 14:31:53.178806+00'),
	('382c8157-8932-45b9-a4c0-bb1d85a8c99c', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', '120d5677-7fb4-4589-8b8d-5899a079ce94', 9.00, 0, false, 10, true, '2026-05-11 14:33:45.511684+00', '2026-05-11 14:33:45.511684+00'),
	('be587204-74a4-4f36-9ec2-5d8a11850a84', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', '0874852c-0770-430c-8fd1-736b9c447386', 14.00, 1, false, 10, true, '2026-05-11 14:33:55.075526+00', '2026-05-11 14:33:55.075526+00'),
	('9199a4c4-e4c2-49a7-8cfb-3ec749a1ee65', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', 'dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 29.00, 2, false, 10, true, '2026-05-11 14:34:09.055054+00', '2026-05-11 14:34:09.055054+00'),
	('8b777fdc-c8e7-436f-b33a-fe28f83de999', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', '348d65d9-bae6-45a3-9936-d9c82a2d1091', 59.00, 3, false, 10, true, '2026-05-11 14:34:24.955163+00', '2026-05-11 14:34:24.955163+00'),
	('7038fa6a-e01c-4659-a7a7-61fff680930f', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', '5291abcb-cf59-46c9-b22d-0e30689faace', 59.00, 4, false, 10, true, '2026-05-11 14:34:48.296235+00', '2026-05-11 14:34:48.296235+00'),
	('ae7af907-e9af-455d-b932-9d886ba012f4', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', '276503d8-38af-4103-8592-d1628ec5563f', 39.00, 5, false, 10, true, '2026-05-11 14:35:14.738202+00', '2026-05-11 14:35:14.738202+00'),
	('5a48f6a0-e898-41bf-b141-65ede693b0d9', '29f747fe-e697-4a4a-8947-26402df84483', '276503d8-38af-4103-8592-d1628ec5563f', 39.00, 5, false, 10, true, '2026-05-11 14:35:40.28765+00', '2026-05-11 14:35:40.28765+00'),
	('72368f77-c2f8-4688-9b22-86d700145423', '29f747fe-e697-4a4a-8947-26402df84483', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 19.00, 6, false, 10, true, '2026-05-11 14:35:52.399102+00', '2026-05-11 14:35:52.399102+00'),
	('153a44c3-e085-4299-b00e-1e9aadef3c2a', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 19.00, 6, false, 10, true, '2026-05-11 14:36:10.626281+00', '2026-05-11 14:36:10.626281+00'),
	('101bccf8-91cd-4b4c-9fbf-18f826bb9799', '4f2b93b3-57da-4ac0-a817-905e5df2a7f1', '5bc68ec6-9220-49d6-8ee4-43711a140298', 10.00, 1, false, 10, true, '2026-05-11 15:24:10.164133+00', '2026-05-11 15:24:10.164133+00'),
	('6e8ac2d1-527d-4196-93c2-29db2508a647', '4f2b93b3-57da-4ac0-a817-905e5df2a7f1', 'a8554531-44b7-4cfd-83b5-1e587d27cc33', 10.00, 2, false, 10, true, '2026-05-11 15:24:23.354286+00', '2026-05-11 15:24:23.354286+00'),
	('1d012a4f-d232-4aa6-b66e-f175b54cc154', '81c099ca-e564-4e0a-9bda-40e0c74f5d88', 'dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 30.00, 0, false, 10, true, '2026-05-11 15:38:21.397468+00', '2026-05-11 15:38:21.397468+00'),
	('356e90f1-19f8-4e87-a39c-f3e0f1d5eb51', '81c099ca-e564-4e0a-9bda-40e0c74f5d88', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 10.00, 1, false, 10, true, '2026-05-11 15:38:46.798602+00', '2026-05-11 15:38:46.798602+00'),
	('c58b7889-8caf-4ee3-9c37-ecd0f72104aa', 'cff0a614-a8fe-4940-a683-699916229049', 'dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 30.00, 0, false, 10, true, '2026-05-11 15:39:07.713671+00', '2026-05-11 15:39:07.713671+00'),
	('c4df644f-05a2-4eb3-9305-8c9c8f97a517', 'cff0a614-a8fe-4940-a683-699916229049', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 10.00, 1, false, 10, true, '2026-05-11 15:39:17.328025+00', '2026-05-11 15:39:17.328025+00'),
	('42572911-0778-4afc-9333-6fc4963fcc6a', 'd462d62c-090e-4077-9c4e-7bf245184067', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 10.00, 0, false, 10, true, '2026-05-11 15:39:35.353975+00', '2026-05-11 15:39:35.353975+00'),
	('62f2b89b-ef27-49d2-ba68-a18ac840240c', 'd462d62c-090e-4077-9c4e-7bf245184067', 'dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 30.00, 1, false, 10, true, '2026-05-11 15:39:49.255993+00', '2026-05-11 15:39:49.255993+00'),
	('81ddb9f9-fd08-4e10-b4f2-6df305827506', 'd659b3fa-7bd1-4fc6-8283-0cdc2a53cc68', 'dcc8e702-3d0a-4b8a-9b89-eb5ec3a04a76', 30.00, 0, false, 10, true, '2026-05-11 15:40:04.24487+00', '2026-05-11 15:40:04.24487+00'),
	('cc8381ff-1e56-4f0f-b715-921e2b6df8a8', 'd659b3fa-7bd1-4fc6-8283-0cdc2a53cc68', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 10.00, 1, false, 10, true, '2026-05-11 15:40:15.485887+00', '2026-05-11 15:40:15.485887+00'),
	('52f34f89-61c3-4e5e-a636-dcbe09c8373d', '7377916b-0a9c-4265-b74f-adffb3829df7', '120d5677-7fb4-4589-8b8d-5899a079ce94', 9.00, 2, false, 1, true, '2026-08-12 13:39:07.153568+00', '2026-08-12 13:39:07.153568+00'),
	('7cbb1706-eaef-4a88-bb34-05d7d91f18bb', '95a6f7d5-f4b3-46a5-bfa1-b45ed2bdbeb3', '0874852c-0770-430c-8fd1-736b9c447386', 15.00, 1, false, 10, true, '2026-05-11 15:40:44.304935+00', '2026-05-11 15:40:50.957515+00'),
	('a6f6caf1-cad1-4e0f-936e-2e287ec56517', '95a6f7d5-f4b3-46a5-bfa1-b45ed2bdbeb3', '120d5677-7fb4-4589-8b8d-5899a079ce94', 10.00, 0, false, 10, true, '2026-05-11 15:40:34.745169+00', '2026-05-11 15:40:56.46121+00'),
	('00b05589-cc19-4bad-9744-37aa2b117944', '95a6f7d5-f4b3-46a5-bfa1-b45ed2bdbeb3', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 20.00, 2, false, 1, true, '2026-05-11 15:41:25.543805+00', '2026-05-11 15:41:25.543805+00'),
	('7119470b-47fa-492f-9ed0-d57aed9e1f97', '1c03c204-fc44-4872-91cc-fa0ac0a56e95', '5e04fc42-5278-4dbb-85b6-630b28488c47', 10.00, 0, false, 10, true, '2026-05-11 15:48:07.89176+00', '2026-05-11 15:48:07.89176+00'),
	('fd074bdc-3152-4794-94c4-42b24f68e19a', '1c03c204-fc44-4872-91cc-fa0ac0a56e95', '5bc68ec6-9220-49d6-8ee4-43711a140298', 10.00, 1, false, 10, true, '2026-05-11 15:48:19.363779+00', '2026-05-11 15:48:19.363779+00'),
	('85cd66a1-a6f8-43cd-b43d-7cff8caceeed', '1c03c204-fc44-4872-91cc-fa0ac0a56e95', '6bacad78-3622-4d28-b882-7ce41b5a6389', 10.00, 2, false, 10, true, '2026-05-11 15:49:47.333527+00', '2026-05-11 15:49:47.333527+00'),
	('f8b42860-6f23-4601-af28-19c6598240ed', '4f2b93b3-57da-4ac0-a817-905e5df2a7f1', '6bacad78-3622-4d28-b882-7ce41b5a6389', 10.00, 3, false, 10, true, '2026-05-11 15:50:11.078813+00', '2026-05-11 15:50:11.078813+00'),
	('e933967f-c5b5-447c-93b1-73f22227cd6f', 'be746cdf-6994-4c17-9f81-863d6e9aebb9', '5e04fc42-5278-4dbb-85b6-630b28488c47', 10.00, 0, false, 1, true, '2026-05-12 11:13:59.187291+00', '2026-05-12 11:13:59.187291+00'),
	('30f55037-0c27-4281-9ff5-4388e29a5eaa', 'd659b3fa-7bd1-4fc6-8283-0cdc2a53cc68', '348d65d9-bae6-45a3-9936-d9c82a2d1091', 59.00, 2, false, 10, true, '2026-07-01 00:33:59.960504+00', '2026-07-01 00:35:28.881856+00'),
	('2841ef52-88a1-432c-af12-5080e7dfbf91', 'd462d62c-090e-4077-9c4e-7bf245184067', '348d65d9-bae6-45a3-9936-d9c82a2d1091', 60.00, 2, false, 10, true, '2026-07-01 00:35:44.99538+00', '2026-07-01 00:35:44.99538+00'),
	('5d4156d5-9181-44db-81de-5af886981b6f', '7377916b-0a9c-4265-b74f-adffb3829df7', '0874852c-0770-430c-8fd1-736b9c447386', 15.00, 3, false, 1, true, '2026-08-12 13:39:21.653432+00', '2026-08-12 13:39:21.653432+00'),
	('298106a7-fcd0-40d6-a3c8-563acea560d6', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', '570689b0-4003-4a17-9d0a-deb625f9d51d', 59.00, 6, false, 1, true, '2026-09-16 09:52:09.490786+00', '2026-09-16 09:52:09.490786+00'),
	('f72da716-5703-4c9a-aa3e-9a9e47041882', '7377916b-0a9c-4265-b74f-adffb3829df7', '570689b0-4003-4a17-9d0a-deb625f9d51d', 59.00, 6, false, 1, true, '2026-09-25 08:19:00.634466+00', '2026-09-25 08:19:00.634466+00'),
	('1c8afd23-3e71-4ebb-9ffb-be89171023ed', '7377916b-0a9c-4265-b74f-adffb3829df7', 'caa8c6df-a181-4e86-b2b0-43fa94de66c4', 19.00, 4, false, 1, false, '2026-08-12 13:39:29.503816+00', '2026-08-12 13:39:50.005023+00'),
	('64b0c0dd-d876-4824-a101-93a8063afb70', '7377916b-0a9c-4265-b74f-adffb3829df7', '5963dbe1-073d-4f08-9dbf-e66aff9eeb9a', 49.00, 4, false, 1, true, '2026-08-13 13:34:51.741335+00', '2026-08-13 13:34:51.741335+00'),
	('3120e2cc-78ae-4ad3-b9f1-d773a7a4ff6a', '7377916b-0a9c-4265-b74f-adffb3829df7', '0c5d66a1-1788-42d1-9718-3b878c0711c3', 14.00, 5, false, 1, true, '2026-08-13 13:35:59.286912+00', '2026-08-13 13:35:59.286912+00'),
	('99783b1e-021a-4f36-954c-aa0a64509d93', 'a0630752-2ee4-47dd-be7b-d4b640c403ab', '0c5d66a1-1788-42d1-9718-3b878c0711c3', 15.00, 0, false, 1, true, '2026-08-13 13:39:07.158086+00', '2026-08-13 13:39:07.158086+00'),
	('f1ee822a-4538-409f-ace2-c1779729ae6f', '76297e08-9297-4b3e-9ed0-364f3fe22786', '93bb53a6-5c59-4ac9-9daa-3b19b2fa21cd', 15.00, 0, false, 1, true, '2026-08-15 12:52:05.7826+00', '2026-08-15 12:52:05.7826+00'),
	('32f3ca1d-8c6b-4483-b583-36fb5bf659d6', '29f747fe-e697-4a4a-8947-26402df84483', '9d994717-c664-4a5c-a1ce-24e8b24a4025', 59.00, 7, false, 1, true, '2026-08-27 13:52:39.861168+00', '2026-08-27 13:52:39.861168+00'),
	('ae98322b-2f6a-48c7-a63f-e5afb34468a7', '58ed8be4-d89d-4dc2-bf8a-23dcef6691c7', '9d994717-c664-4a5c-a1ce-24e8b24a4025', 59.00, 7, false, 1, true, '2026-08-27 13:52:56.028198+00', '2026-08-27 13:52:56.028198+00'),
	('37796fb6-171e-4e02-9157-cc5dedfed3ae', '29f747fe-e697-4a4a-8947-26402df84483', '570689b0-4003-4a17-9d0a-deb625f9d51d', 59.00, 6, false, 1, true, '2026-09-16 09:51:53.711984+00', '2026-09-16 09:51:53.711984+00'),
	('5c383478-00c8-4e40-b38e-eff8c98490e3', '37e5fb1c-4879-45cc-b9b4-8e90cb782711', '570689b0-4003-4a17-9d0a-deb625f9d51d', 60.00, 3, false, 1, true, '2026-09-25 08:19:49.783103+00', '2026-09-25 08:20:06.064838+00'),
	('f91b3dad-7857-4a8a-bc3c-e78cd33fdc44', '871c7ff3-8f64-476c-8fed-4f63b2f69a78', '0c5d66a1-1788-42d1-9718-3b878c0711c3', 10.00, 0, false, 1, true, '2026-08-13 13:39:59.911273+00', '2026-09-28 12:18:45.008641+00'),
	('2e08723c-f108-46b1-8705-0c3cf0e8ccc1', 'd462d62c-090e-4077-9c4e-7bf245184067', '570689b0-4003-4a17-9d0a-deb625f9d51d', 59.00, 3, false, 1, true, '2026-09-30 08:36:03.81827+00', '2026-09-30 08:36:03.81827+00'),
	('aa29380f-eea0-40e3-82c8-6848630e6ae3', '4f2b93b3-57da-4ac0-a817-905e5df2a7f1', '328990a4-93e6-41ad-8c40-4e1868740a6c', 10.00, 4, false, 1, true, '2026-10-07 06:24:25.818518+00', '2026-10-07 06:24:25.818518+00'),
	('bab1f825-25dd-4dd1-9590-aabfc4b7cf6c', '4f2b93b3-57da-4ac0-a817-905e5df2a7f1', '31bb4b20-40f6-4588-9ec6-a3d7887e9ece', 10.00, 5, false, 1, true, '2026-10-07 06:24:33.31179+00', '2026-10-07 06:24:33.31179+00'),
	('66b76af3-93b8-4e62-a3c0-89614328379a', '54e1fa7e-62df-42fb-8f47-2a1d7a1b0045', '5e04fc42-5278-4dbb-85b6-630b28488c47', 10.00, 0, false, 10, true, '2026-10-18 16:17:33.951731+00', '2026-10-18 16:17:33.951731+00'),
	('e7a72941-a387-43dd-a815-e4941c4ec7af', '54e1fa7e-62df-42fb-8f47-2a1d7a1b0045', '5bc68ec6-9220-49d6-8ee4-43711a140298', 10.00, 1, false, 10, true, '2026-10-18 16:17:47.704302+00', '2026-10-18 16:17:47.704302+00'),
	('91ba442e-b00f-4498-8f11-c66d34698e8b', '54e1fa7e-62df-42fb-8f47-2a1d7a1b0045', '328990a4-93e6-41ad-8c40-4e1868740a6c', 10.00, 2, false, 10, true, '2026-10-18 16:18:00.487648+00', '2026-10-18 16:18:00.487648+00'),
	('f002c40a-d1e0-40de-968a-0c8ca6b0f267', '54e1fa7e-62df-42fb-8f47-2a1d7a1b0045', 'a8554531-44b7-4cfd-83b5-1e587d27cc33', 10.00, 3, false, 10, true, '2026-10-18 16:18:08.334284+00', '2026-10-18 16:18:08.334284+00'),
	('ce1d5bde-2dcb-4990-a9a2-2990acac4f8e', '54e1fa7e-62df-42fb-8f47-2a1d7a1b0045', '31bb4b20-40f6-4588-9ec6-a3d7887e9ece', 10.00, 4, false, 10, true, '2026-10-18 16:18:26.554799+00', '2026-10-18 16:18:26.554799+00'),
	('57ebe67f-249c-4e29-bcb3-cfd7cdae105c', '54e1fa7e-62df-42fb-8f47-2a1d7a1b0045', '6bacad78-3622-4d28-b882-7ce41b5a6389', 10.00, 5, false, 10, true, '2026-10-18 16:18:41.918872+00', '2026-10-18 16:18:41.918872+00'),
	('499eec28-6d88-43a2-96aa-e181101e2572', '37e5fb1c-4879-45cc-b9b4-8e90cb782711', '348d65d9-bae6-45a3-9936-d9c82a2d1091', 60.00, 2, false, 1, false, '2026-07-01 00:36:27.250341+00', '2026-10-22 03:24:54.009976+00'),
	('a81b3d81-2cdf-4a1f-91c2-3af736c17bb3', '81c099ca-e564-4e0a-9bda-40e0c74f5d88', '570689b0-4003-4a17-9d0a-deb625f9d51d', 59.00, 4, false, 1, true, '2026-10-01 10:34:26.599659+00', '2026-11-25 03:56:23.591243+00'),
	('93a2d106-5052-42da-b244-c2179572c9ee', 'cff0a614-a8fe-4940-a683-699916229049', '570689b0-4003-4a17-9d0a-deb625f9d51d', 60.00, 3, false, 1, true, '2026-10-22 03:24:28.39511+00', '2026-10-22 03:24:35.289879+00'),
	('33bf5c63-cb3c-477d-abf7-bab4aaf67021', 'cff0a614-a8fe-4940-a683-699916229049', '348d65d9-bae6-45a3-9936-d9c82a2d1091', 60.00, 2, false, 1, false, '2026-07-01 00:36:47.506791+00', '2026-10-22 03:24:38.943385+00') ON CONFLICT DO NOTHING;


--
-- Data for Name: quick_notes; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.quick_notes (id, label, type, options, is_active, created_at, updated_at) VALUES
	('f91d748f-400e-43a7-9777-88a52ceece7c', 'ကြက်ဥပြုတ်', 'radio', '["မထည့်", "ပိုထည့်"]', true, '2026-05-09 12:09:11.142+00', '2026-05-09 12:22:00.199+00'),
	('f6ffb6da-8920-40ff-9497-2da612ae287f', 'ကြက်ဥကြော်', 'radio', '["အနှစ်မကျက်", "အနှစ်ကျက်", "မွှေကြော်", "ကြွပ်ကြွပ်လေး"]', true, '2026-05-09 12:24:56.391+00', '2026-05-09 12:24:56.391+00'),
	('7557b8a3-7f56-4c18-baf9-0214e091f5cd', 'မစိုးကြော်', 'radio', '["မထည့်", "ပိုထည့်"]', true, '2026-05-09 12:29:54.471+00', '2026-05-09 12:29:54.472+00'),
	('a555ea31-29db-466f-a60a-297c03bd5a86', 'အိုးဘဲဥ', 'radio', '["မထည့်", "ပိုထည့်"]', true, '2026-05-09 11:36:49.932+00', '2026-05-09 21:22:28.046+00'),
	('6cfcf6fa-804d-4e98-8e89-b10f69dc8a88', 'ငါးဖယ်', 'radio', '["မထည့်", "ပိုထည့်"]', true, '2026-05-09 11:35:52.232+00', '2026-05-09 21:22:36.078+00'),
	('4b0b82f8-f84e-4aaf-9a1e-9e3e34bd4440', 'အရွက်', 'radio', '["မထည့်", "များများ"]', true, '2026-03-29 16:45:00.886+00', '2026-03-29 16:45:00.886+00'),
	('76a0986e-e296-418e-899c-0c084cf3d496', 'ခရမ်းချဉ်သီး', 'radio', '["မထည့်", "များများ"]', true, '2026-03-29 16:45:19.152+00', '2026-03-29 16:45:19.152+00'),
	('dbb19569-8abb-4a3d-9bc5-2552c793ed39', 'ပဲကြော်', 'radio', '["မထည့်", "ပိုထည့်"]', true, '2026-05-09 11:37:32.268+00', '2026-05-09 21:22:43.977+00'),
	('c10b3806-12f0-42bd-9636-b6dcbad9d7ec', 'အချို', 'radio', '["No", "Low", "Med", "High"]', true, '2026-03-29 16:45:42.31+00', '2026-03-29 16:45:42.31+00'),
	('c162ac0e-51be-4b0a-b255-e9cc5f29860e', 'အရသာ', 'radio', '["ပုံမှန်", "ပေါ့ဆိမ်", "ကျဆိမ့်", "ချိုဆိမ့်", "ပေါ့ကျ"]', true, '2026-05-11 14:24:39.562+00', '2026-05-11 14:24:39.562+00'),
	('4c4d869a-3665-4dfa-ac7a-ad0259415212', 'မညပ်ပဲထည့်ပေးပါ', 'radio', '["မညပ်"]', true, '2026-05-11 14:44:30.274+00', '2026-05-11 14:44:30.274+00'),
	('b6df3418-4dad-4ed8-8fef-f02d8258f5c1', 'မြေပဲ', 'radio', '["မထည့်", "များများ"]', true, '2026-03-29 15:03:47.564+00', '2026-05-09 11:23:15.495+00'),
	('85d83f8d-7053-43cf-be1c-57495dee4b79', 'အချဉ်', 'radio', '["များများ", "မထည့်"]', true, '2026-03-29 16:45:47.462+00', '2026-05-09 11:24:24.038+00'),
	('148e89be-3376-474e-b5b2-2e534005f4fb', 'အသား', 'radio', '["မထည့်"]', true, '2026-05-09 11:32:50.282+00', '2026-05-09 11:32:50.282+00'),
	('326eb347-3dff-4f36-b2af-9164d348040f', 'အငံ', 'radio', '["လျော့", "မထည့်", "များ"]', true, '2026-03-29 16:45:53.067+00', '2026-05-09 11:33:18.34+00'),
	('5079b123-3e0c-45a4-a547-362150b29cb7', 'ငှက်ပျောအူ', 'radio', '["လျော့ထည့်", "မထည့်", "များများ"]', true, '2026-05-11 15:26:30.777+00', '2026-05-11 15:26:30.778+00'),
	('7346d639-40c2-480f-a1e2-a89e705fbdbb', 'ဥနီ', 'radio', '["မထည့်", "များများ"]', true, '2026-05-15 04:58:36.267+00', '2026-05-15 04:58:36.267+00'),
	('dad7aedb-c0fc-4a14-814c-831c3e70f27c', 'ပုဇွန်ခြောက်', 'radio', '["No"]', true, '2026-05-16 09:00:15.725+00', '2026-05-16 09:00:15.725+00'),
	('3a930ecf-879b-44a6-9d97-c52562c1da29', 'Big TH', 'radio', '["Low", "Med", "High"]', true, '2026-05-18 03:43:35.521+00', '2026-05-18 03:43:35.521+00'),
	('3ef9e4ef-922d-4343-89df-017559306a54', 'Big TH (Copy)', 'radio', '["Low", "Med", "High"]', true, '2026-05-18 03:43:43.109+00', '2026-05-18 03:43:43.109+00'),
	('f71e6bbc-ab95-470f-96e1-113d670a8e92', 'အနှစ်ပြောင်း', 'radio', '["ခရမ်းချဉ်", "ချဉ်ပေါင်"]', true, '2026-06-05 04:48:15.937+00', '2026-06-05 04:48:15.937+00'),
	('21b6fec6-0e19-4045-80cc-d17f545aca7c', 'အစပ်', 'radio', '["မထည့်", "လျော့", "စပ်စပ်"]', true, '2026-05-08 10:55:56.793+00', '2026-05-09 11:52:52.954+00'),
	('d60efb6c-98a7-4254-8edf-7c9612f0b512', 'အီကြာကွေး', 'radio', '["မထည့်", "ပိုထည့်"]', true, '2026-05-09 11:55:31.47+00', '2026-05-09 11:55:31.47+00'),
	('59c5eb6a-b852-4253-9321-a9f1ec5b7541', 'ဆီ', 'radio', '["လျော့"]', true, '2026-05-09 12:01:12.367+00', '2026-05-09 12:01:12.367+00'),
	('2fb61546-5545-412a-818c-356b6e0e851a', 'ကြက်သွန်ကြော်', 'radio', '["မထည့်", "ပိုထည့်"]', true, '2026-05-09 12:03:04.557+00', '2026-05-09 12:03:04.558+00'),
	('638f53d3-07b2-4dfa-868d-19b7af64ddbb', 'ကြက်သွန်နီ', 'radio', '["မထည့်", "များများ"]', true, '2026-05-09 12:10:34.688+00', '2026-05-09 12:10:34.689+00'),
	('0a41707f-ff64-44f8-a118-92a6c02430dd', 'နံနံပင်', 'radio', '["မထည့်", "များများ"]', true, '2026-05-09 12:11:06.849+00', '2026-05-09 12:11:06.849+00'),
	('a271b445-060c-4d5b-955a-bdadede014dd', 'သံပုရာသီး', 'radio', '["ပိုထည့်", "မထည့်", "တခါထဲညှစ်ထည့်"]', true, '2026-05-09 12:12:25.685+00', '2026-05-09 12:13:09.983+00'),
	('58a47ea7-99f4-4ab2-b7de-489d82a17bbe', 'ကြက်သွန်မြိတ်', 'radio', '["မထည့်", "ပိုထည့်"]', true, '2026-05-09 12:15:59.754+00', '2026-05-09 12:15:59.756+00'),
	('c7d88707-39e1-4297-8ccd-d69e2a8330d9', 'ကြက်သွန်နှစ်', 'radio', '["မထည့်", "ပိုထည့်", "သပ်သပ်ထုပ်ပေး"]', true, '2026-05-11 14:16:20.22+00', '2026-09-16 09:21:28.396+00'),
	('f3380292-a6fe-4692-9598-5cdcdba33484', 'ရေခဲ', 'radio', '["လျော့", "မထည့်", "သပ်သပ်ခွဲထည့်"]', true, '2026-05-09 12:43:52.889+00', '2026-09-16 09:21:50.253+00'),
	('b8808c69-2b03-41e1-b727-a2fc66fa6fc4', 'တခါထဲ', 'radio', '["နွှင်ပေး"]', true, '2026-05-11 15:06:53.572+00', '2026-09-16 09:22:12.006+00'),
	('8925927c-39cb-4dd6-883d-4af486bf5be0', 'ချဉ်ပေါင်', 'radio', '["မထည့်", "လျှော့", "ပိုထည့်"]', true, '2026-09-16 09:22:57.83+00', '2026-09-16 09:22:57.83+00'),
	('a128bad5-cd26-4bd9-b302-f98b8814fd7e', 'အာလူး', 'radio', '["မထည့်", "လျှော့", "ပိုထည့်"]', true, '2026-09-16 09:23:26.767+00', '2026-09-16 09:23:26.767+00'),
	('3249453a-8392-47dc-b691-ef4919445816', '+ ဇီးဖျော်ရည်', 'radio', '["Free"]', true, '2026-12-01 05:05:49.468+00', '2026-12-01 05:05:49.468+00') ON CONFLICT DO NOTHING;


--
-- PostgreSQL database dump complete
--



-- Three made-up staff (local only) for trying staff delivery trips.
insert into public.employees (name, phone, position, daily_rate) values
  ('Ko Min (test)', '0800000001', 'Rider', 400),
  ('Ma Thida (test)', '0800000002', 'Kitchen', 400),
  ('Ko Zaw (test)', '0800000003', 'Rider', 400);
