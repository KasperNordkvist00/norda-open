-- Matcher i set och legs (bäst av 1, 3 eller 5), bara för två spelare.
alter table norda.rounds add column sets int not null default 1 check (sets in (1,3,5)), add column legs int not null default 1 check (legs in (1,3,5));

drop function public.norda_start(text, uuid, text[], int, boolean, text, boolean);
create function public.norda_start(p_code text, p_id uuid, p_players text[], p_start int, p_double boolean, p_device text, p_cup boolean default true, p_sets int default 1, p_legs int default 1) returns void language plpgsql security definer set search_path = '' as $$
declare r int; c int; begin
  if exists (select 1 from norda.rounds where id = p_id) then return; end if;
  r := norda.bump(p_code);
  if cardinality(p_players) not between 2 and 10 or length(p_device) not between 8 and 60 or (cardinality(p_players) > 2 and (p_sets > 1 or p_legs > 1))
    or (select count(*) from norda.players where code = p_code and id = any(p_players)) <> cardinality(p_players) then raise exception 'fel spelare'; end if;
  if (select count(*) from norda.rounds where code = p_code) >= 2000 then raise exception 'for manga matcher'; end if;
  update norda.groups set start = p_start, double = p_double where code = p_code
    returning case when p_cup and target > 0 then cup else 0 end into c;
  insert into norda.rounds(id, code, cup, nr, rev, players, start, double, scorer, sets, legs)
    values (p_id, p_code, c, 1 + (select count(*) from norda.rounds x where x.code = p_code and x.cup = c and not x.deleted), r, p_players, p_start, p_double, p_device, p_sets, p_legs);
end $$;
revoke all on function public.norda_start(text, uuid, text[], int, boolean, text, boolean, int, int) from public;
grant execute on function public.norda_start(text, uuid, text[], int, boolean, text, boolean, int, int) to anon, authenticated;

create or replace function public.norda_sync(p_code text, p_since int, p_device text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g norda.groups; begin
  select * into g from norda.groups where code = p_code and deleted is null;
  if g.code is null then return null; end if;
  if g.rev = p_since then return jsonb_build_object('rev', g.rev); end if;
  return jsonb_build_object('rev', g.rev, 'name', g.name, 'cup', g.cup, 'target', g.target, 'start', g.start, 'double', g.double,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'gone', gone) order by created, id), '[]') from norda.players where code = p_code),
    'rounds', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cup', cup, 'nr', nr, 'players', players, 'start', start, 'double', double, 'sets', sets, 'legs', legs,
        'darts', darts, 'ended', ended, 'deleted', deleted, 'mine', scorer = p_device, 'at', extract(epoch from created)::bigint) order by created), '[]')
      from norda.rounds where code = p_code and rev > p_since));
end $$;
