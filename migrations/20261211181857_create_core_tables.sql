-- create core tables
--
-- Houses, the invite links to them, their members (owners with an account,
-- relatives who joined by link), one plan version per member, pins, and the
-- usage counters behind daily limits.
--
-- Every write goes through the app's route handlers as service_role, which
-- check the caller with one authorise() function first. So no client role
-- gets an insert, update or delete grant or policy on any table. Signed-in
-- members may read the rows of the houses they belong to (select only);
-- anon gets nothing. Row level security is the backstop.

create schema if not exists private;

create table public.houses (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null references auth."user"(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 80),
  locale     text not null default 'en' check (locale in ('en', 'ar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index houses_owner_id_idx on public.houses (owner_id);

-- An invite link. The token itself is never stored: only its SHA-256 (hex).
create table public.invites (
  id           uuid primary key default gen_random_uuid(),
  house_id     uuid not null references public.houses(id) on delete cascade,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default (now() + interval '30 days'),
  revoked_at   timestamptz,
  -- New people who joined through this link, and the most it lets in.
  joined_count integer not null default 0,
  max_joins    integer not null default 12 check (max_joins between 1 and 12),
  check (joined_count between 0 and max_joins)
);
create index invites_house_id_idx on public.invites (house_id);

-- A person in a house. Owners have a user_id; relatives who joined by link
-- have an invite_id and a hashed guest secret (the cookie holds the secret).
create table public.members (
  id                uuid primary key default gen_random_uuid(),
  house_id          uuid not null references public.houses(id) on delete cascade,
  user_id           text references auth."user"(id) on delete cascade,
  display_name      text not null check (char_length(display_name) between 1 and 60),
  role              text not null check (role in ('owner', 'contributor')),
  invite_id         uuid references public.invites(id) on delete set null,
  guest_secret_hash text check (guest_secret_hash ~ '^[0-9a-f]{64}$'),
  created_at        timestamptz not null default now(),
  unique (house_id, user_id)
);
create index members_user_id_idx on public.members (user_id);
create index members_invite_id_idx on public.members (invite_id);

-- One full snapshot of the plan per member.
create table public.plan_versions (
  id         uuid primary key default gen_random_uuid(),
  house_id   uuid not null references public.houses(id) on delete cascade,
  member_id  uuid not null references public.members(id) on delete cascade,
  source     text not null check (source in ('ai', 'wizard', 'manual')),
  plan       jsonb not null check (octet_length(plan::text) < 65536),
  updated_at timestamptz not null default now(),
  unique (house_id, member_id)
);
create index plan_versions_member_id_idx on public.plan_versions (member_id);

-- A memory pinned inside a room. Belongs to the house, not to a version.
create table public.pins (
  id           uuid primary key default gen_random_uuid(),
  house_id     uuid not null references public.houses(id) on delete cascade,
  member_id    uuid not null references public.members(id) on delete cascade,
  room_key     text not null check (char_length(room_key) between 1 and 64),
  u            double precision not null check (u between 0 and 1),
  v            double precision not null check (v between 0 and 1),
  kind         text not null check (kind in ('text', 'photo', 'voice')),
  body         text not null default '' check (char_length(body) <= 1000),
  media_key    text check (char_length(media_key) between 1 and 200),
  media_type   text check (char_length(media_type) between 1 and 100),
  media_bytes  integer check (media_bytes between 1 and 4194304),
  duration_sec double precision check (duration_sec between 0 and 300),
  consent      boolean not null default false,
  created_at   timestamptz not null default now(),
  -- Text pins carry no media; photo and voice pins always do.
  check ((kind = 'text') = (media_key is null)),
  check ((media_key is null) = (media_type is null) and (media_key is null) = (media_bytes is null)),
  -- A voice note needs the speaker's agreement.
  check (kind <> 'voice' or consent)
);
create index pins_house_id_idx on public.pins (house_id);
create index pins_member_id_idx on public.pins (member_id);

-- Counters for daily limits (model calls, joins). Server only.
create table public.usage (
  day     date not null default current_date,
  subject text not null check (char_length(subject) between 1 and 200),
  kind    text not null check (char_length(kind) between 1 and 40),
  count   integer not null default 0 check (count >= 0),
  primary key (day, subject, kind)
);

alter table public.houses        enable row level security;
alter table public.invites       enable row level security;
alter table public.members       enable row level security;
alter table public.plan_versions enable row level security;
alter table public.pins          enable row level security;
alter table public.usage         enable row level security;

-- The houses the signed-in caller belongs to. A security definer function in
-- a schema the Data API does not serve, so the policy on members can read
-- members without the policy recursion error (42P17).
create function private.my_house_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select m.house_id from public.members m where m.user_id = (select auth.uid()) $$;
revoke all on function private.my_house_ids() from public;
grant usage on schema private to authenticated;
grant execute on function private.my_house_ids() to authenticated;

-- Members read the rows of their own houses. Nothing else, for any client role.
create policy "houses_select_member" on public.houses for select
  to authenticated using (id in (select private.my_house_ids()));
create policy "invites_select_member" on public.invites for select
  to authenticated using (house_id in (select private.my_house_ids()));
create policy "members_select_member" on public.members for select
  to authenticated using (house_id in (select private.my_house_ids()));
create policy "plan_versions_select_member" on public.plan_versions for select
  to authenticated using (house_id in (select private.my_house_ids()));
create policy "pins_select_member" on public.pins for select
  to authenticated using (house_id in (select private.my_house_ids()));
-- usage: no policy and no grant. Only the server reads and writes it.

-- Select only. Token and guest-secret hashes are left out of the column grants.
grant select on public.houses, public.plan_versions, public.pins to authenticated;
grant select (id, house_id, created_at, expires_at, revoked_at, joined_count, max_joins)
  on public.invites to authenticated;
grant select (id, house_id, user_id, display_name, role, invite_id, created_at)
  on public.members to authenticated;

grant all on public.houses, public.invites, public.members, public.plan_versions,
  public.pins, public.usage to service_role;

-- "Insert or add one if below the limit", in one statement. Returns the new
-- count, or null when the limit was already reached.
create function public.bump_usage(p_subject text, p_kind text, p_limit integer)
  returns integer
  language sql volatile set search_path = ''
  as $$
    insert into public.usage as u (day, subject, kind, count)
    values (current_date, p_subject, p_kind, 1)
    on conflict (day, subject, kind) do update set count = u.count + 1
      where u.count < p_limit
    returning u.count
  $$;
revoke execute on function public.bump_usage(text, text, integer) from public, anon, authenticated;
grant execute on function public.bump_usage(text, text, integer) to service_role;

-- Counts one new person joining through an invite, if the link is live and
-- not full. Returns the new count, or null when it was refused.
create function public.take_invite_join(p_invite uuid)
  returns integer
  language sql volatile set search_path = ''
  as $$
    update public.invites
       set joined_count = joined_count + 1
     where id = p_invite
       and revoked_at is null
       and expires_at > now()
       and joined_count < max_joins
    returning joined_count
  $$;
revoke execute on function public.take_invite_join(uuid) from public, anon, authenticated;
grant execute on function public.take_invite_join(uuid) to service_role;
