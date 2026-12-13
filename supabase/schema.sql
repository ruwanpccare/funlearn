-- FunLearn දත්ත පදනම. Supabase Dashboard → SQL Editor හි මුළු ගොනුවම paste කර Run කරන්න.

-- 1. ලියාපදිංචි විස්තර
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  child_name     text not null check (char_length(trim(child_name)) between 1 and 100),
  date_of_birth  date not null,
  age            smallint not null,            -- ලියාපදිංචි වන දිනයේ වයස
  guardian_name  text not null check (char_length(trim(guardian_name)) between 1 and 100),
  email          text not null,                -- භාරකරුගේ (ගිණුමේ) ඊමේල්
  created_at     timestamptz not null default now()
);

-- 2. සෑම ලොගින් වීමක්ම
create table if not exists public.login_events (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users (id) on delete cascade,  -- ලොගින් ID
  email         text not null,
  method        text,                          -- password / oauth / ...
  session_id    uuid not null unique,
  logged_in_at  timestamptz not null default now()
);
create index if not exists login_events_user_idx on public.login_events (user_id, logged_in_at desc);

-- වයස සහ ඊමේල් server එකේදීම සකසයි (browser එක විශ්වාස නොකරයි)
create or replace function public.fill_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
declare years int;
begin
  years := extract(year from age(current_date, new.date_of_birth));
  if new.date_of_birth > current_date or years < 2 or years > 18 then
    raise exception 'age_range';
  end if;
  new.age := years;
  select u.email into new.email from auth.users u where u.id = new.id;
  return new;
end $$;

drop trigger if exists fill_profile on public.profiles;
create trigger fill_profile before insert or update on public.profiles
  for each row execute function public.fill_profile();

create or replace function public.record_login()
returns void language plpgsql security definer set search_path = '' as $$
declare sid uuid := (auth.jwt() ->> 'session_id')::uuid;
begin
  if auth.uid() is null or sid is null then
    raise exception 'not signed in';
  end if;
  insert into public.login_events (user_id, email, method, session_id)
  select u.id, u.email, auth.jwt() -> 'amr' -> 0 ->> 'method', sid
  from auth.users u where u.id = auth.uid()
  on conflict (session_id) do nothing;
end $$;

-- ආරක්ෂාව: එක් එක් කෙනාට තමන්ගේ දත්ත පමණි
alter table public.profiles     enable row level security;
alter table public.login_events enable row level security;

drop policy if exists "own profile read"   on public.profiles;
drop policy if exists "own profile insert" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
drop policy if exists "own logins read"    on public.login_events;

create policy "own profile read"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "own profile insert" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "own profile update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "own logins read"    on public.login_events for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.profiles, public.login_events from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.login_events to authenticated;

revoke execute on function public.record_login() from public, anon;
grant execute on function public.record_login() to authenticated;
revoke execute on function public.fill_profile() from public, anon, authenticated;
