-- App home: the order page menu carries the banners and cards; only admins upload their pictures.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'email', 'boss@example.test',
    'app_metadata', app)::text, true);
$$;
grant execute on all functions in schema pg_temp to authenticated;

insert into public.order_page_links (token, psid, expires_at) values ('tokhome0000000000000000000000001', 'psid-home', now() + interval '1 hour');
insert into public.app_settings (key, value) values ('order_page', '{"home": {"banners": [
  {"id": "b1", "name": "Secret promo", "path": "home/b1.jpg", "on": true},
  {"id": "b2", "name": "Off one", "path": "home/b2.jpg", "on": false}],
  "cards": [{"cat": "tag:new", "on": true, "color": "#e0584a", "text": "#ffffff", "width": "half", "pos": {"x": 5, "y": -10, "z": 1.2}}]}}')
on conflict (key) do update set value = public.app_settings.value || excluded.value;

set local role anon;
select is(public.order_page_menu('tokhome0000000000000000000000001') #>> '{home,banners,0,path}', 'home/b1.jpg', 'the page gets the banners');
select is(jsonb_array_length(public.order_page_menu('tokhome0000000000000000000000001') #> '{home,banners}'), 1, 'but not the ones turned off');
select is(public.order_page_menu('tokhome0000000000000000000000001') #> '{home,banners,0}', '{"id": "b1", "path": "home/b1.jpg"}', 'and never their names');
select is(public.order_page_menu('tokhome0000000000000000000000001') #>> '{home,cards,0,text}', '#ffffff', 'cards carry their text colour');
select is(public.order_page_menu('tokhome0000000000000000000000001') #>> '{home,cards,0,width}', 'half', 'and their width');
select is(public.order_page_menu('tokhome0000000000000000000000001') #> '{home,cards,0,pos}', '{"x": 5, "y": -10, "z": 1.2}', 'and where the dish sits');

set local role authenticated;
select pg_temp.as_app('{"role": "staff"}');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('order-page', 'home/x.jpg') $$, '42501', null, 'staff cannot upload home pictures');
select pg_temp.as_app('{"role": "admin"}');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('order-page', 'home/a.jpg') $$, 'an admin uploads a home picture');
select lives_ok($$ update storage.objects set name = 'home/b.jpg' where bucket_id = 'order-page' and name = 'home/a.jpg' $$, 'and can replace it');

select * from finish();
rollback;
