create table if not exists public.location_points (
  id text primary key,
  type text not null check (type in ('zip', 'country')),
  country_code text not null,
  country_name text not null,
  label text not null,
  detail text not null,
  lat double precision not null,
  lon double precision not null,
  precision text not null,
  saved_at timestamptz not null default now()
);

alter table public.location_points enable row level security;

drop policy if exists "Public can read location points" on public.location_points;
drop policy if exists "Public can insert location points" on public.location_points;
drop policy if exists "Public can update location points" on public.location_points;

create policy "Public can read location points"
on public.location_points
for select
to anon
using (true);

create policy "Public can insert location points"
on public.location_points
for insert
to anon
with check (true);

create policy "Public can update location points"
on public.location_points
for update
to anon
using (true)
with check (true);
