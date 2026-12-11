-- media fallback table
--
-- Photo and voice bytes, used only when no S3 bucket is attached
-- (BUCKET_NAME unset). The server writes through the Data API as
-- service_role, whose request body is capped at 1 MiB, so one object is
-- stored as numbered parts of at most 512 KiB. No client role gets any
-- grant: media is served through /api/media/[...key], which checks the caller.

create table public.media (
  id         uuid primary key default gen_random_uuid(),
  house_id   uuid not null references public.houses(id) on delete cascade,
  key        text not null check (char_length(key) between 1 and 200),
  part       integer not null default 0 check (part between 0 and 63),
  type       text not null check (char_length(type) between 1 and 100),
  -- Size of the whole object, repeated on every part.
  bytes      integer not null check (bytes between 1 and 4194304),
  data       bytea not null check (octet_length(data) between 1 and 524288),
  created_at timestamptz not null default now(),
  unique (key, part)
);
create index media_house_id_idx on public.media (house_id);

alter table public.media enable row level security;

grant all on public.media to service_role;
