-- Radera ett gäng för alla. Raden göms i stället för att tas bort, så att den går att få tillbaka:
-- update norda.groups set deleted = null where code = '...';
alter table norda.groups add column deleted timestamptz;

create or replace function norda.bump(p_code text) returns int language plpgsql set search_path = '' as $$
declare r int; begin
  update norda.groups set rev = rev + 1 where code = p_code and deleted is null returning rev into r;
  if r is null then raise exception 'okand kod'; end if;
  return r;
end $$;

create function public.norda_drop(p_code text, p_name text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update norda.groups set deleted = now(), rev = rev + 1 where code = p_code and deleted is null and lower(btrim(name)) = lower(btrim(p_name));
  return found;
end $$;
revoke all on function public.norda_drop(text, text) from public;
grant execute on function public.norda_drop(text, text) to anon, authenticated;

create or replace function public.norda_sync(p_code text, p_since int, p_device text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g norda.groups; begin
  select * into g from norda.groups where code = p_code and deleted is null;
  if g.code is null then return null; end if;
  if g.rev = p_since then return jsonb_build_object('rev', g.rev); end if;
  return jsonb_build_object('rev', g.rev, 'name', g.name, 'cup', g.cup, 'target', g.target, 'start', g.start, 'double', g.double,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'gone', gone) order by created, id), '[]') from norda.players where code = p_code),
    'rounds', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cup', cup, 'nr', nr, 'players', players, 'start', start, 'double', double,
        'darts', darts, 'ended', ended, 'deleted', deleted, 'mine', scorer = p_device, 'at', extract(epoch from created)::bigint) order by created), '[]')
      from norda.rounds where code = p_code and rev > p_since));
end $$;
