-- atomic limits join and media store
--
-- Fixes from the backend review. Every limit the app enforces is now one
-- atomic step in Postgres, so two requests at once cannot both pass a
-- check-then-insert:
--   - create_house: houses per account (advisory lock on the owner), and an
--     id that already exists answers with its real owner, never "created";
--   - create_invite: live links per house (row lock on the house);
--   - join_new_member: takes a join slot AND inserts the member in one
--     transaction, so a failed insert never uses up a slot, and refuses a
--     name already used by a relative of the house;
--   - reserve_house_media / release_house_media: a per-house byte counter
--     for the 200 MB cap, raised before a file is stored and lowered only
--     after it is deleted, so files left behind by a failed request still
--     count against the cap.
-- pins.media_store records where each file was kept (S3 or the media table),
-- so switching storage later never strands earlier files.
--
-- Every function is security invoker (only service_role, which bypasses row
-- level security, may execute it), with an empty search_path.
--
-- Correction to 20261211181859_media_fallback_table.sql (applied, so not
-- edited): its header says an object is stored in parts of "at most 512 KiB".
-- The app writes parts of 384 KiB (src/lib/server/media.ts, PART_BYTES), so a
-- hex-encoded part stays well under the Data API's 1 MiB signed-request cap;
-- 524288 in that table's check is only an upper bound.

-- Where each pin's file is kept. Rows before this migration used the table
-- (no bucket was attached anywhere yet).
alter table public.pins add column media_store text check (media_store in ('s3', 'table'));
update public.pins set media_store = 'table' where media_key is not null;
alter table public.pins add constraint pins_media_store_with_key
  check ((media_key is null) = (media_store is null));

-- Bytes of stored files a house holds (its pins' files, plus any left behind
-- that could not be deleted yet).
alter table public.houses add column media_bytes bigint not null default 0 check (media_bytes >= 0);
update public.houses h
   set media_bytes = coalesce((select sum(p.media_bytes) from public.pins p where p.house_id = h.id), 0);

-- Creates the house unless it exists. Returns one row: the house's id, its
-- owner, and whether this call created it; no row when the account already
-- owns p_max_houses houses.
create function public.create_house(
  p_id uuid, p_owner text, p_title text, p_locale text, p_created_at timestamptz, p_max_houses integer
)
  returns table (house_id uuid, house_owner text, created boolean)
  language plpgsql volatile set search_path = ''
  as $$
  declare
    v_owner text;
  begin
    -- One create at a time per account, so the count below cannot be raced.
    perform pg_advisory_xact_lock(hashtextextended('hwl:houses:' || p_owner, 0));
    select h.owner_id into v_owner from public.houses h where h.id = p_id;
    if found then
      return query select p_id, v_owner, false;
      return;
    end if;
    if (select count(*) from public.houses h where h.owner_id = p_owner) >= p_max_houses then
      return;
    end if;
    insert into public.houses (id, owner_id, title, locale, created_at)
      values (p_id, p_owner, p_title, p_locale, coalesce(least(p_created_at, now()), now()))
      on conflict on constraint houses_pkey do nothing;
    if found then
      return query select p_id, p_owner, true;
      return;
    end if;
    -- Another account created this id in between: report its real owner.
    select h.owner_id into v_owner from public.houses h where h.id = p_id;
    return query select p_id, v_owner, false;
  end
  $$;

-- A new invite link, unless the house already has p_max_live working links
-- (not switched off, not expired, not full). No row when it is refused.
create function public.create_invite(p_house uuid, p_token_hash text, p_max_live integer)
  returns setof public.invites
  language plpgsql volatile set search_path = ''
  as $$
  begin
    -- One at a time per house, so two requests cannot both take the last place.
    perform 1 from public.houses h where h.id = p_house for update;
    if not found then
      return;
    end if;
    if (select count(*) from public.invites i
         where i.house_id = p_house and i.revoked_at is null and i.expires_at > now()
           and i.joined_count < i.max_joins) >= p_max_live then
      return;
    end if;
    return query insert into public.invites (house_id, token_hash) values (p_house, p_token_hash) returning *;
  end
  $$;

-- A new person joins through an invite: 'joined', 'full' (the link is full,
-- switched off, expired or gone) or 'name_taken' (a relative of this house
-- already uses that name; they should pick it from the list). The slot and
-- the member are taken together: if the insert fails, the count rolls back.
create function public.join_new_member(p_invite uuid, p_member uuid, p_name text, p_secret_hash text)
  returns text
  language plpgsql volatile set search_path = ''
  as $$
  declare
    v_house uuid;
  begin
    select i.house_id into v_house from public.invites i where i.id = p_invite;
    if not found then
      return 'full';
    end if;
    -- One new name at a time per house, so two people cannot both take one name.
    perform pg_advisory_xact_lock(hashtextextended('hwl:names:' || v_house::text, 0));
    if exists (select 1 from public.members m
                where m.house_id = v_house and m.user_id is null and m.role = 'contributor'
                  and lower(m.display_name) = lower(p_name)) then
      return 'name_taken';
    end if;
    update public.invites i
       set joined_count = i.joined_count + 1
     where i.id = p_invite and i.revoked_at is null and i.expires_at > now() and i.joined_count < i.max_joins;
    if not found then
      return 'full';
    end if;
    insert into public.members (id, house_id, display_name, role, invite_id, guest_secret_hash)
      values (p_member, v_house, p_name, 'contributor', p_invite, p_secret_hash);
    return 'joined';
  end
  $$;

-- Counts p_bytes of a new file against the house's cap. Returns the new
-- total, or null when it would go over p_limit (or the house is gone).
create function public.reserve_house_media(p_house uuid, p_bytes integer, p_limit bigint)
  returns bigint
  language sql volatile set search_path = ''
  as $$
    update public.houses h
       set media_bytes = h.media_bytes + p_bytes
     where h.id = p_house and p_bytes > 0 and h.media_bytes + p_bytes <= p_limit
    returning h.media_bytes
  $$;

-- Gives back p_bytes after a file was deleted (never below zero).
create function public.release_house_media(p_house uuid, p_bytes integer)
  returns bigint
  language sql volatile set search_path = ''
  as $$
    update public.houses h
       set media_bytes = greatest(0, h.media_bytes - p_bytes)
     where h.id = p_house and p_bytes > 0
    returning h.media_bytes
  $$;

revoke execute on function public.create_house(uuid, text, text, text, timestamptz, integer) from public, anon, authenticated;
revoke execute on function public.create_invite(uuid, text, integer) from public, anon, authenticated;
revoke execute on function public.join_new_member(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.reserve_house_media(uuid, integer, bigint) from public, anon, authenticated;
revoke execute on function public.release_house_media(uuid, integer) from public, anon, authenticated;
grant execute on function public.create_house(uuid, text, text, text, timestamptz, integer) to service_role;
grant execute on function public.create_invite(uuid, text, integer) to service_role;
grant execute on function public.join_new_member(uuid, uuid, text, text) to service_role;
grant execute on function public.reserve_house_media(uuid, integer, bigint) to service_role;
grant execute on function public.release_house_media(uuid, integer) to service_role;
