-- Generated spirit pick images. Public, so the dashboard and deck can show
-- them by URL. Only the service role writes (no insert/update policies).
insert into storage.buckets (id, name, public)
values ('spirit-images', 'spirit-images', true)
on conflict (id) do update set public = true;
