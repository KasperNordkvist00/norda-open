-- Matcher spelas fritt (cup 0) och räknas i topplistan. Turnering är ett tillval med eget nummer.
alter table norda.groups alter column target set default 0;
update norda.groups g set target = 0 where target = 5 and not exists (select 1 from norda.rounds r where r.code = g.code);

drop function public.norda_start(text, uuid, text[], int, boolean, text);
create function public.norda_start(p_code text, p_id uuid, p_players text[], p_start int, p_double boolean, p_device text, p_cup boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare r int; c int; begin
  if exists (select 1 from norda.rounds where id = p_id) then return; end if;
  r := norda.bump(p_code);
  if cardinality(p_players) not between 2 and 10 or length(p_device) not between 8 and 60
    or (select count(*) from norda.players where code = p_code and id = any(p_players)) <> cardinality(p_players) then raise exception 'fel spelare'; end if;
  if (select count(*) from norda.rounds where code = p_code) >= 2000 then raise exception 'for manga matcher'; end if;
  update norda.groups set start = p_start, double = p_double where code = p_code
    returning case when p_cup and target > 0 then cup else 0 end into c;
  insert into norda.rounds(id, code, cup, nr, rev, players, start, double, scorer)
    values (p_id, p_code, c, 1 + (select count(*) from norda.rounds x where x.code = p_code and x.cup = c and not x.deleted), r, p_players, p_start, p_double, p_device);
end $$;
revoke all on function public.norda_start(text, uuid, text[], int, boolean, text, boolean) from public;
grant execute on function public.norda_start(text, uuid, text[], int, boolean, text, boolean) to anon, authenticated;

create or replace function public.norda_sync(p_code text, p_since int, p_device text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g norda.groups; begin
  select * into g from norda.groups where code = p_code;
  if g.code is null then return null; end if;
  if g.rev = p_since then return jsonb_build_object('rev', g.rev); end if;
  return jsonb_build_object('rev', g.rev, 'name', g.name, 'cup', g.cup, 'target', g.target, 'start', g.start, 'double', g.double,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'gone', gone) order by created, id), '[]') from norda.players where code = p_code),
    'rounds', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cup', cup, 'nr', nr, 'players', players, 'start', start, 'double', double,
        'darts', darts, 'ended', ended, 'deleted', deleted, 'mine', scorer = p_device, 'at', extract(epoch from created)::bigint) order by created), '[]')
      from norda.rounds where code = p_code and rev > p_since));
end $$;
