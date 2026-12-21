-- When each member last looked at the house chat, so a line can say "Seen by …".
-- One row per member. Read and written by the server only, like room_messages.

create table public.chat_reads (
  house_id     uuid not null references public.houses(id) on delete cascade,
  member_id    uuid not null references public.members(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (house_id, member_id)
);
create index chat_reads_member_id_idx on public.chat_reads (member_id);

-- Like `usage` and `room_messages`: no policy and no grant for any client role.
alter table public.chat_reads enable row level security;
grant all on public.chat_reads to service_role;
