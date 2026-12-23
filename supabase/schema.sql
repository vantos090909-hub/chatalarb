create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  role text not null default 'guest', -- guest | member | vip | admin | owner
  level int not null default 0,
  points int not null default 0,
  country text not null default 'سوريا',
  gender text not null default 'other', -- male | female | other
  name_color text not null default '#38bdf8',
  text_color text not null default '#e2e8f0',
  sound_enabled boolean not null default true,
  block_private_media boolean not null default false,
  hide_friends boolean not null default false,
  bio text not null default '',
  bio_song_url text,
  updated_at timestamptz not null default now()
);

create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  bg_image text,
  accent_color text not null default '#0ea5e9',
  tenant_id uuid references profiles(id),
  rent_expires_at timestamptz,
  pinned_message text
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade,
  sender_id uuid references profiles(id) on delete cascade,
  recipient_id uuid references profiles(id) on delete cascade,
  is_private boolean not null default false,
  kind text not null default 'text', -- text | image | video | audio
  content text not null,
  deleted_for_both boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists ignores (
  blocker_id uuid references profiles(id) on delete cascade,
  blocked_id uuid references profiles(id) on delete cascade,
  primary key (blocker_id, blocked_id)
);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles(id) on delete set null,
  target_user_id uuid references profiles(id) on delete set null,
  last_messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists banned_words (
  id serial primary key,
  word text unique not null
);

create table if not exists global_alerts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references profiles(id) on delete set null,
  message text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
