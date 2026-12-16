-- A short chat inside each room of a house, so relatives can talk a room out.
-- Belongs to the house, not to a version. Read and written by the server only.

create table public.room_messages (
  id         uuid primary key default gen_random_uuid(),
  house_id   uuid not null references public.houses(id) on delete cascade,
  member_id  uuid not null references public.members(id) on delete cascade,
  room_key   text not null check (char_length(room_key) between 1 and 64),
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index room_messages_room_idx on public.room_messages (house_id, room_key, created_at);
create index room_messages_member_id_idx on public.room_messages (member_id);

-- Like `usage`: no policy and no grant for any client role.
alter table public.room_messages enable row level security;
grant all on public.room_messages to service_role;
