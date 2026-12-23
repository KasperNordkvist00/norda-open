-- Norda Open. Ligger i ett eget schema och delar inget med andra tabeller i projektet.
-- Webbläsaren når bara funktionerna public.norda_*. Den som har gängets kod får läsa och ändra.
create schema norda;
revoke all on schema norda from public;

create table norda.groups(
  code text primary key, name text not null check (length(name) between 1 and 30),
  rev int not null default 1, cup int not null default 1,
  target int not null default 5 check (target between 0 and 100),
  start int not null default 301, double boolean not null default false,
  created timestamptz not null default now());
create table norda.players(
  code text not null references norda.groups on delete cascade, id text not null check (id ~ '^[a-z0-9]{4,20}$'),
  name text not null check (length(name) between 1 and 18), gone boolean not null default false,
  created timestamptz not null default now(), primary key(code, id));
create unique index players_name on norda.players(code, lower(name));
create table norda.rounds(
  id uuid primary key, code text not null references norda.groups on delete cascade,
  cup int not null, nr int not null, rev int not null, players text[] not null,
  start int not null check (start in (101,301,501)), double boolean not null,
  darts jsonb not null default '[]', ended boolean not null default false, deleted boolean not null default false,
  scorer text not null, created timestamptz not null default now());
create index rounds_code on norda.rounds(code, rev);
alter table norda.groups enable row level security;
alter table norda.players enable row level security;
alter table norda.rounds enable row level security;

-- Låser gänget och ger nästa revisionsnummer, så att ändringar kommer i ordning.
create function norda.bump(p_code text) returns int language plpgsql set search_path = '' as $$
declare r int; begin
  update norda.groups set rev = rev + 1 where code = p_code returning rev into r;
  if r is null then raise exception 'okand kod'; end if;
  return r;
end $$;

create function public.norda_create(p_name text) returns text language plpgsql security definer set search_path = '' as $$
declare c text; b bytea; begin
  if (select count(*) from norda.groups where created > now() - interval '1 hour') >= 100 then raise exception 'for manga nya gang'; end if;
  loop
    b := uuid_send(gen_random_uuid());
    select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + get_byte(b, i) % 31, 1), '') into c from generate_series(0, 5) i;
    insert into norda.groups(code, name) values (c, btrim(p_name)) on conflict do nothing;
    if found then return c; end if;
  end loop;
end $$;

create function public.norda_sync(p_code text, p_since int, p_device text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g norda.groups; begin
  select * into g from norda.groups where code = p_code;
  if g.code is null then return null; end if;
  if g.rev = p_since then return jsonb_build_object('rev', g.rev); end if;
  return jsonb_build_object('rev', g.rev, 'name', g.name, 'cup', g.cup, 'target', g.target, 'start', g.start, 'double', g.double,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'gone', gone) order by created, id), '[]') from norda.players where code = p_code),
    'rounds', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cup', cup, 'nr', nr, 'players', players, 'start', start, 'double', double,
        'darts', darts, 'ended', ended, 'deleted', deleted, 'mine', scorer = p_device) order by created), '[]')
      from norda.rounds where code = p_code and rev > p_since));
end $$;

create function public.norda_player(p_code text, p_id text, p_name text, p_gone boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform norda.bump(p_code);
  update norda.players set gone = p_gone where code = p_code and (id = p_id or lower(name) = lower(btrim(p_name)));
  if found or p_gone then return; end if;
  if (select count(*) from norda.players where code = p_code) >= 60 then raise exception 'for manga spelare'; end if;
  insert into norda.players(code, id, name) values (p_code, p_id, btrim(p_name));
end $$;

create function public.norda_start(p_code text, p_id uuid, p_players text[], p_start int, p_double boolean, p_device text) returns void language plpgsql security definer set search_path = '' as $$
declare r int; begin
  if exists (select 1 from norda.rounds where id = p_id) then return; end if;
  r := norda.bump(p_code);
  if cardinality(p_players) not between 2 and 10 or length(p_device) not between 8 and 60
    or (select count(*) from norda.players where code = p_code and id = any(p_players)) <> cardinality(p_players) then raise exception 'fel spelare'; end if;
  if (select count(*) from norda.rounds where code = p_code) >= 2000 then raise exception 'for manga rundor'; end if;
  update norda.groups set start = p_start, double = p_double where code = p_code;
  insert into norda.rounds(id, code, cup, nr, rev, players, start, double, scorer)
    select p_id, p_code, g.cup, 1 + (select count(*) from norda.rounds x where x.code = p_code and x.cup = g.cup and not x.deleted), r, p_players, p_start, p_double, p_device
    from norda.groups g where g.code = p_code;
end $$;

-- Bara enheten som räknar får spara. Svarar false om någon annan har tagit över.
create function public.norda_save(p_code text, p_id uuid, p_darts jsonb, p_ended boolean, p_device text) returns boolean language plpgsql security definer set search_path = '' as $$
declare r int; begin
  if jsonb_typeof(p_darts) <> 'array' or jsonb_array_length(p_darts) > 3000 or length(p_darts::text) > 30000 then raise exception 'fel pilar'; end if;
  r := norda.bump(p_code);
  update norda.rounds set darts = p_darts, ended = p_ended, rev = r where code = p_code and id = p_id and scorer = p_device and not deleted;
  return found;
end $$;

create function public.norda_take(p_code text, p_id uuid, p_device text) returns void language plpgsql security definer set search_path = '' as $$
declare r int; begin
  if length(p_device) not between 8 and 60 then raise exception 'fel enhet'; end if;
  r := norda.bump(p_code);
  update norda.rounds set scorer = p_device, rev = r where code = p_code and id = p_id;
end $$;

create function public.norda_remove(p_code text, p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r int; begin
  r := norda.bump(p_code);
  update norda.rounds set deleted = true, darts = '[]', rev = r where code = p_code and id = p_id;
end $$;

-- p_from hindrar att två som trycker samtidigt startar två nya turneringar.
create function public.norda_cup(p_code text, p_target int, p_new boolean, p_from int) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform norda.bump(p_code);
  update norda.groups set target = p_target, cup = cup + (case when p_new then 1 else 0 end) where code = p_code and cup = p_from;
end $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname like 'norda\_%' loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;
