-- Run this in Supabase -> SQL Editor.
-- It preserves the existing registration flow (photo required) while adding
-- server-side anti-spam controls and tightening public access.

-- 1) Schema updates (safe for existing projects)
create table if not exists public.site_settings (
  id integer primary key default 1,
  membership_open boolean not null default true,
  closed_message text,
  updated_at timestamptz default now()
);

insert into public.site_settings (id, membership_open)
values (1, true)
on conflict (id) do nothing;

alter table public.members add column if not exists gender text;
alter table public.members add column if not exists consent_at timestamptz;

-- Optional hardening for data quality (keep photo required)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'members_photo_url_required') then
    alter table public.members add constraint members_photo_url_required check (photo_url is not null and length(trim(photo_url)) > 0);
  end if;
end $$;

create index if not exists members_created_at_idx on public.members (created_at desc);
create index if not exists members_student_id_idx on public.members (student_id);

-- 2) RLS
alter table public.members enable row level security;
alter table public.events enable row level security;
alter table public.site_settings enable row level security;

-- Members: block direct public/client inserts. Registrations go through /api/register
-- using the server-side service role key. Admins (authenticated) can still read.
drop policy if exists "anyone can join" on public.members;
drop policy if exists "admins read members" on public.members;
create policy "admins read members"
  on public.members for select
  to authenticated
  using (true);

-- Events (unchanged intent)
drop policy if exists "public read events" on public.events;
drop policy if exists "admins write events" on public.events;
create policy "public read events" on public.events for select using (true);
create policy "admins write events"
  on public.events for all
  to authenticated
  using (true)
  with check (true);

-- Site settings: public can read open/closed state; only admins can change it.
drop policy if exists "public read site settings" on public.site_settings;
drop policy if exists "admins manage site settings" on public.site_settings;
create policy "public read site settings"
  on public.site_settings for select
  using (true);
create policy "admins manage site settings"
  on public.site_settings for all
  to authenticated
  using (true)
  with check (true);

-- 3) Storage
insert into storage.buckets (id, name, public)
values ('event-images','event-images',true), ('member-photos','member-photos',true)
on conflict (id) do nothing;

-- Public read for images (needed for ID cards/QR verification/admin views)
drop policy if exists "public read images" on storage.objects;
create policy "public read images"
  on storage.objects for select
  using (bucket_id in ('event-images','member-photos'));

-- IMPORTANT: remove direct anonymous photo uploads. Registration uploads now happen
-- server-side via /api/register (service role), which bypasses storage RLS safely.
drop policy if exists "anyone uploads member photo" on storage.objects;

-- Admin-only event image management
drop policy if exists "admins manage event images" on storage.objects;
create policy "admins manage event images"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'event-images')
  with check (bucket_id = 'event-images');

-- 4) Public ID verification RPC (used by /id/[id])
-- Returns only fields needed for the public member card.
create or replace function public.get_member_card(member_id uuid)
returns table (
  id uuid,
  id_code text,
  full_name text,
  student_id text,
  program text,
  year_level text,
  photo_url text
)
language sql
security definer
set search_path = public
as $$
  select m.id, m.id_code, m.full_name, m.student_id, m.program, m.year_level, m.photo_url
  from public.members m
  where m.id = member_id
  limit 1;
$$;

revoke all on function public.get_member_card(uuid) from public;
grant execute on function public.get_member_card(uuid) to anon, authenticated;
