-- Member profiles: one row per Supabase Auth user, created automatically on sign-up.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(btrim(username)) between 1 and 30),
  role text not null default 'member' check (role in ('guest', 'member', 'vip', 'admin', 'owner')),
  level int not null default 1,
  points int not null default 0,
  country text not null default 'سوريا',
  gender text not null default 'other' check (gender in ('male', 'female', 'other')),
  name_color text not null default '#38bdf8',
  text_color text not null default '#e2e8f0',
  sound_enabled boolean not null default true,
  block_private_media boolean not null default false,
  hide_friends boolean not null default false,
  bio text not null default '',
  bio_song_url text,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Members read and edit only their own row. role, level and points are left out
-- of the column grant, so a member cannot promote themselves from the browser.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (
  username, country, gender, name_color, text_color, sound_enabled,
  block_private_media, hide_friends, bio, bio_song_url
) on public.profiles to authenticated;

create policy "Members read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Members update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create function public.set_profile_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_profile_updated_at();

-- The name comes from the sign-up form (username) or the Google account (full_name / name).
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(
      nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'username'), 30)), ''),
      nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'full_name'), 30)), ''),
      nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'name'), 30)), ''),
      'عضو'
    )
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_profile_updated_at() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
