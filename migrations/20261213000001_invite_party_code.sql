-- 5-digit party code for invites so relatives on phones can join without
-- scanning a QR code or pasting a long URL.

alter table public.invites
  add column if not exists party_code text check (party_code ~ '^[0-9]{5}$');

create unique index if not exists invites_live_party_code_idx
  on public.invites (party_code)
  where party_code is not null and revoked_at is null;

create or replace function public.create_invite_with_code(
  p_house uuid,
  p_token_hash text,
  p_party_code text,
  p_max_live integer
)
  returns setof public.invites
  language plpgsql volatile set search_path = ''
  as $$
  begin
    perform 1 from public.houses h where h.id = p_house for update;
    if not found then
      return;
    end if;
    if (select count(*) from public.invites i
         where i.house_id = p_house and i.revoked_at is null and i.expires_at > now()
           and i.joined_count < i.max_joins) >= p_max_live then
      return;
    end if;
    return query
      insert into public.invites (house_id, token_hash, party_code)
      values (p_house, p_token_hash, p_party_code)
      returning *;
  end
  $$;

revoke execute on function public.create_invite_with_code(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.create_invite_with_code(uuid, text, text, integer) to service_role;
