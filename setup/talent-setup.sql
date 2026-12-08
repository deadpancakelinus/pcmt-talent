-- PCMT Talent tables
-- run this in the supabase SQL editor (same project as the fantasy site)
-- ok to run more than once

-- ROLES
--   manager  = everything + can give/take any role (shovels03, set up automatically the first time they log in)
--   admin    = can edit anything + give/take the talent role
--   talent   = can add notes
--   viewer   = anyone logged in with no role, can only look

-- everyone who has logged into the site (so admins can find them)
create table if not exists public.talent_people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text,
  role text check (role in ('manager', 'admin', 'talent')),
  role_by text,
  role_at timestamptz,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
alter table public.talent_people enable row level security;
drop policy if exists "see yourself" on public.talent_people;
create policy "see yourself" on public.talent_people for select using (user_id = auth.uid());

-- the secret code for the "join as talent" link
create table if not exists public.talent_settings (
  id int primary key default 1 check (id = 1),
  join_code text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 18)
);
insert into public.talent_settings (id) values (1) on conflict do nothing;
alter table public.talent_settings enable row level security;
-- no policies = only the functions below can read it

-- old member list from the first version -> talent role
do $$ begin
  if to_regclass('public.talent_members') is not null then
    insert into public.talent_people (user_id, name, role, role_by, role_at)
    select m.user_id, p.name, 'talent', 'moved over', now() from public.talent_members m left join public.profiles p on p.id = m.user_id
    on conflict (user_id) do update set role = coalesce(talent_people.role, 'talent');
  end if;
end $$;

-- your role ('manager' / 'admin' / 'talent' / 'viewer', or null if not logged in)
create or replace function public.talent_role_of(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p_user is null then null else coalesce((select role from talent_people where user_id = p_user), 'viewer') end;
$$;

create or replace function public.is_viewer() returns boolean
language sql stable security definer set search_path = public as $$ select auth.uid() is not null; $$;
create or replace function public.is_talent() returns boolean
language sql stable security definer set search_path = public as $$ select public.talent_role_of(auth.uid()) in ('talent', 'admin', 'manager'); $$;
create or replace function public.is_talent_admin() returns boolean
language sql stable security definer set search_path = public as $$ select public.talent_role_of(auth.uid()) in ('admin', 'manager'); $$;
grant execute on function public.talent_role_of(uuid), public.is_viewer(), public.is_talent(), public.is_talent_admin() to anon, authenticated;

-- the site calls this when you log in. saves you to the people list and gives back your role.
-- if nobody is manager yet and you are shovels03 on discord, you become manager.
-- (uses the discord name from auth.identities, which people cant change themselves)
create or replace function public.talent_hello() returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  discord text;
  shown text;
begin
  if me is null then return null; end if;
  select lower(regexp_replace(coalesce(i.identity_data->>'name', i.identity_data->>'full_name', ''), '#0$', '')),
         coalesce(i.identity_data->'custom_claims'->>'global_name', i.identity_data->>'full_name', i.identity_data->>'name')
    into discord, shown
    from auth.identities i where i.user_id = me and i.provider = 'discord' limit 1;
  shown := coalesce((select name from profiles where id = me), shown, 'Someone');
  insert into talent_people (user_id, name) values (me, left(shown, 60))
    on conflict (user_id) do update set last_seen = now(), name = left(excluded.name, 60);
  if discord = 'shovels03' and not exists (select 1 from talent_people where role = 'manager') then
    update talent_people set role = 'manager', role_by = 'setup', role_at = now() where user_id = me;
  end if;
  return public.talent_role_of(me);
end $$;

-- the "join as talent" link. right code = talent role (doesnt lower anyones role)
create or replace function public.talent_join(p_code text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if p_code is null or p_code <> (select join_code from talent_settings where id = 1) then raise exception 'That talent link is old or wrong. Ask an admin for the new one.'; end if;
  perform public.talent_hello();
  update talent_people set role = 'talent', role_by = 'talent link', role_at = now() where user_id = auth.uid() and role is null;
  return public.talent_role_of(auth.uid());
end $$;

-- admins+ can see the code (to copy the link) and make a new one (old link stops working)
create or replace function public.talent_join_code() returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_talent_admin() then raise exception 'Admins only.'; end if;
  return (select join_code from talent_settings where id = 1);
end $$;
create or replace function public.talent_new_join_code() returns text
language plpgsql security definer set search_path = public as $$
declare code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 18);
begin
  if not public.is_talent_admin() then raise exception 'Admins only.'; end if;
  update talent_settings set join_code = code where id = 1;
  return code;
end $$;

-- the People page (admins+)
create or replace function public.talent_people_list() returns table (user_id uuid, name text, role text, role_by text, role_at timestamptz, last_seen timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_talent_admin() then raise exception 'Admins only.'; end if;
  return query select p.user_id, p.name, coalesce(p.role, 'viewer'), p.role_by, p.role_at, p.last_seen from talent_people p order by p.last_seen desc;
end $$;

-- give or take a role. p_role = 'admin' / 'talent' / 'viewer' (viewer = take the role away)
--   manager: can set anyone (not themselves) to admin, talent or viewer
--   admin: can only give or take talent, and only from talent/viewers
create or replace function public.talent_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare
  mine text := public.talent_role_of(auth.uid());
  theirs text := public.talent_role_of(p_user);
  who text := coalesce((select name from talent_people where user_id = auth.uid()), 'Someone');
begin
  if p_role not in ('admin', 'talent', 'viewer') then raise exception 'Unknown role.'; end if;
  if p_user = auth.uid() then raise exception 'You cant change your own role.'; end if;
  if not exists (select 1 from talent_people where user_id = p_user) then raise exception 'That person hasnt logged in yet.'; end if;
  if mine = 'manager' then
    if theirs = 'manager' then raise exception 'Cant change the manager.'; end if;
  elsif mine = 'admin' then
    if theirs not in ('talent', 'viewer') or p_role = 'admin' then raise exception 'Admins can only give or take the talent role.'; end if;
  else
    raise exception 'Admins only.';
  end if;
  update talent_people set role = case when p_role = 'viewer' then null else p_role end, role_by = who, role_at = now() where user_id = p_user;
  insert into talent_log (who, who_name, action, item, player, details)
  values (auth.uid(), who, case when p_role = 'viewer' then 'took' else 'gave' end, 'role', (select name from talent_people where user_id = p_user),
          case when p_role = 'viewer' then 'took ' || theirs || ' role (now viewer)' else theirs || ' -> ' || p_role end);
end $$;

revoke all on function public.talent_hello(), public.talent_join(text), public.talent_join_code(), public.talent_new_join_code(), public.talent_people_list(), public.talent_set_role(uuid, text) from public, anon;
grant execute on function public.talent_hello(), public.talent_join(text), public.talent_join_code(), public.talent_new_join_code(), public.talent_people_list(), public.talent_set_role(uuid, text) to authenticated;

-- notes (series is 'start|teamA|teamB', same as data.js. empty = general note)
create table if not exists public.talent_notes (
  id bigserial primary key,
  series text,
  event text,
  kind text not null default 'fact' check (kind in ('fact', 'story', 'prod', 'say')),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  teams text[] not null default '{}',
  players text[] not null default '{}',
  pinned boolean not null default false,
  author uuid not null default auth.uid(),
  author_name text not null default 'Talent' check (char_length(author_name) <= 60),
  created_at timestamptz not null default now()
);
create index if not exists talent_notes_series on public.talent_notes (series);
create index if not exists talent_notes_created on public.talent_notes (created_at desc);
alter table public.talent_notes enable row level security;
drop policy if exists "talent read notes" on public.talent_notes;
create policy "talent read notes" on public.talent_notes for select using (public.is_viewer());
drop policy if exists "talent add notes" on public.talent_notes;
create policy "talent add notes" on public.talent_notes for insert with check (public.is_talent() and author = auth.uid());
drop policy if exists "talent edit notes" on public.talent_notes;
create policy "talent edit notes" on public.talent_notes for update using (public.is_talent() and (author = auth.uid() or public.is_talent_admin())) with check (public.is_talent());
drop policy if exists "talent delete notes" on public.talent_notes;
create policy "talent delete notes" on public.talent_notes for delete using ((author = auth.uid() and public.is_talent()) or public.is_talent_admin());

-- vod link for each game
create table if not exists public.talent_vods (
  series text primary key,
  event text,
  vod_url text check (vod_url is null or vod_url ~* '^https://[^\s]+$'),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.talent_vods enable row level security;
drop policy if exists "talent read vods" on public.talent_vods;
create policy "talent read vods" on public.talent_vods for select using (public.is_viewer());
drop policy if exists "talent write vods" on public.talent_vods;
create policy "talent write vods" on public.talent_vods for insert with check (public.is_talent_admin());
drop policy if exists "talent update vods" on public.talent_vods;
create policy "talent update vods" on public.talent_vods for update using (public.is_talent_admin()) with check (public.is_talent_admin());

-- youtube clips for each game
create table if not exists public.talent_clips (
  id bigserial primary key,
  series text not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  url text not null check (url ~* '^https://[^\s]+$'),
  map text check (map is null or char_length(map) <= 30),
  player text check (player is null or char_length(player) <= 60),
  author uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists talent_clips_series on public.talent_clips (series);
alter table public.talent_clips enable row level security;
drop policy if exists "talent read clips" on public.talent_clips;
create policy "talent read clips" on public.talent_clips for select using (public.is_viewer());
drop policy if exists "talent add clips" on public.talent_clips;
create policy "talent add clips" on public.talent_clips for insert with check (public.is_talent_admin() and author = auth.uid());
drop policy if exists "talent delete clips" on public.talent_clips;
create policy "talent delete clips" on public.talent_clips for delete using (public.is_talent_admin());


-- saved facts (the Facts page). anyone on the talent list can add, edit or delete
create table if not exists public.talent_facts (
  id bigserial primary key,
  about text not null default 'general' check (about in ('general', 'team', 'player')),
  team text,
  player text,
  player_name text,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  season text,
  created_by uuid default auth.uid(),
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_by_name text,
  updated_at timestamptz not null default now()
);
create index if not exists talent_facts_team on public.talent_facts (team);
alter table public.talent_facts enable row level security;
drop policy if exists "talent read facts" on public.talent_facts;
create policy "talent read facts" on public.talent_facts for select using (public.is_viewer());
drop policy if exists "talent add facts" on public.talent_facts;
create policy "talent add facts" on public.talent_facts for insert with check (public.is_talent_admin());
drop policy if exists "talent edit facts" on public.talent_facts;
create policy "talent edit facts" on public.talent_facts for update using (public.is_talent_admin()) with check (public.is_talent_admin());
drop policy if exists "talent delete facts" on public.talent_facts;
create policy "talent delete facts" on public.talent_facts for delete using (public.is_talent_admin());

-- team sheet edits (the Teams page). teams-data.js has the starting sheets, edits from the site go here and win
create table if not exists public.talent_sheets (
  code text primary key,
  region text,
  data jsonb not null,
  deleted boolean not null default false,
  last_change text,
  updated_by_name text,
  updated_at timestamptz not null default now()
);
alter table public.talent_sheets enable row level security;
drop policy if exists "talent read sheets" on public.talent_sheets;
create policy "talent read sheets" on public.talent_sheets for select using (public.is_viewer());
drop policy if exists "talent add sheets" on public.talent_sheets;
create policy "talent add sheets" on public.talent_sheets for insert with check (public.is_talent_admin());
drop policy if exists "talent edit sheets" on public.talent_sheets;
create policy "talent edit sheets" on public.talent_sheets for update using (public.is_talent_admin()) with check (public.is_talent_admin());

-- highlights on the Stats page (one row, id 1). highlights.js is the starting copy, edits from the site go here
create table if not exists public.talent_highlights (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  note text,
  last_change text,
  updated_by_name text,
  updated_at timestamptz not null default now()
);
alter table public.talent_highlights enable row level security;
drop policy if exists "talent read highlights" on public.talent_highlights;
create policy "talent read highlights" on public.talent_highlights for select using (public.is_viewer());
drop policy if exists "talent add highlights" on public.talent_highlights;
create policy "talent add highlights" on public.talent_highlights for insert with check (public.is_talent_admin());
drop policy if exists "talent edit highlights" on public.talent_highlights;
create policy "talent edit highlights" on public.talent_highlights for update using (public.is_talent_admin()) with check (public.is_talent_admin());

-- map vetoes (the Game Day page). the pasted veto text for each game
create table if not exists public.talent_vetos (
  series text primary key,
  body text not null check (char_length(body) between 1 and 4000),
  updated_by_name text,
  updated_at timestamptz not null default now()
);
alter table public.talent_vetos enable row level security;
drop policy if exists "talent read vetos" on public.talent_vetos;
create policy "talent read vetos" on public.talent_vetos for select using (public.is_viewer());
drop policy if exists "talent add vetos" on public.talent_vetos;
create policy "talent add vetos" on public.talent_vetos for insert with check (public.is_talent());
drop policy if exists "talent edit vetos" on public.talent_vetos;
create policy "talent edit vetos" on public.talent_vetos for update using (public.is_talent()) with check (public.is_talent());
drop policy if exists "talent delete vetos" on public.talent_vetos;
create policy "talent delete vetos" on public.talent_vetos for delete using (public.is_talent());

-- the log (the Log page). only the trigger below writes to it, nobody can edit or delete rows from the site
create table if not exists public.talent_log (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  who uuid,
  who_name text,
  action text,   -- added / edited / deleted / pinned / unpinned
  item text,     -- note / fact / vod / clip
  series text,
  team text,
  player text,
  details text,
  old_text text
);
create index if not exists talent_log_created on public.talent_log (created_at desc);
alter table public.talent_log enable row level security;
drop policy if exists "talent read log" on public.talent_log;
create policy "talent read log" on public.talent_log for select using (public.is_viewer());

create or replace function public.talent_log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who_name text := coalesce((select name from profiles where id = auth.uid()), 'Someone');
  act text := case TG_OP when 'INSERT' then 'added' when 'UPDATE' then 'edited' else 'deleted' end;
  old_body text;  -- what it said before an edit
begin
  if TG_TABLE_NAME = 'talent_notes' then
    if TG_OP = 'UPDATE' then
      if new.body <> old.body then old_body := old.body; end if;
      if new.pinned is distinct from old.pinned and new.body = old.body then
        act := case when new.pinned then 'pinned' else 'unpinned' end;
      end if;
    end if;
    if TG_OP = 'DELETE' then
      insert into talent_log (who, who_name, action, item, series, team, player, details)
      values (auth.uid(), who_name, act, 'note', old.series, nullif(array_to_string(old.teams, ', '), ''), nullif(array_to_string(old.players, ', '), ''), old.body);
    else
      insert into talent_log (who, who_name, action, item, series, team, player, details, old_text)
      values (auth.uid(), who_name, act, 'note', new.series, nullif(array_to_string(new.teams, ', '), ''), nullif(array_to_string(new.players, ', '), ''), new.body, old_body);
    end if;

  elsif TG_TABLE_NAME = 'talent_facts' then
    if TG_OP = 'UPDATE' and new.body <> old.body then old_body := old.body; end if;
    if TG_OP = 'DELETE' then
      insert into talent_log (who, who_name, action, item, team, player, details)
      values (auth.uid(), who_name, act, 'fact', old.team, coalesce(old.player_name, old.player), old.body);
    else
      insert into talent_log (who, who_name, action, item, team, player, details, old_text)
      values (auth.uid(), who_name, act, 'fact', new.team, coalesce(new.player_name, new.player), new.body, old_body);
    end if;

  elsif TG_TABLE_NAME = 'talent_vods' then
    if TG_OP = 'DELETE' then
      insert into talent_log (who, who_name, action, item, series, details)
      values (auth.uid(), who_name, 'deleted', 'vod', old.series, old.vod_url);
    elsif TG_OP = 'INSERT' then
      if new.vod_url is not null then
        insert into talent_log (who, who_name, action, item, series, details)
        values (auth.uid(), who_name, 'added', 'vod', new.series, new.vod_url);
      end if;
    elsif new.vod_url is distinct from old.vod_url then
      if new.vod_url is null then
        insert into talent_log (who, who_name, action, item, series, details)
        values (auth.uid(), who_name, 'deleted', 'vod', new.series, old.vod_url);
      else
        insert into talent_log (who, who_name, action, item, series, details, old_text)
        values (auth.uid(), who_name, case when old.vod_url is null then 'added' else 'edited' end, 'vod', new.series, new.vod_url, old.vod_url);
      end if;
    end if;

  elsif TG_TABLE_NAME = 'talent_sheets' then
    if TG_OP = 'INSERT' then
      insert into talent_log (who, who_name, action, item, team, details)
      values (auth.uid(), who_name, case when new.deleted then 'deleted' when new.last_change like 'made the sheet%' then 'added' else 'edited' end, 'sheet', new.code, new.last_change);
    elsif TG_OP = 'UPDATE' then
      insert into talent_log (who, who_name, action, item, team, details)
      values (auth.uid(), who_name, case when new.deleted and not old.deleted then 'deleted' when old.deleted and not new.deleted then 'added' else 'edited' end, 'sheet', new.code, new.last_change);
    end if;

  elsif TG_TABLE_NAME = 'talent_highlights' then
    insert into talent_log (who, who_name, action, item, details)
    values (auth.uid(), who_name, 'edited', 'highlights', new.last_change);

  elsif TG_TABLE_NAME = 'talent_vetos' then
    if TG_OP = 'DELETE' then
      insert into talent_log (who, who_name, action, item, series, details)
      values (auth.uid(), who_name, 'deleted', 'veto', old.series, left(old.body, 300));
    else
      insert into talent_log (who, who_name, action, item, series, details)
      values (auth.uid(), who_name, act, 'veto', new.series, left(new.body, 300));
    end if;

  elsif TG_TABLE_NAME = 'talent_clips' then
    if TG_OP = 'DELETE' then
      insert into talent_log (who, who_name, action, item, series, player, details)
      values (auth.uid(), who_name, act, 'clip', old.series, old.player, old.title || ' - ' || old.url);
    else
      insert into talent_log (who, who_name, action, item, series, player, details)
      values (auth.uid(), who_name, act, 'clip', new.series, new.player, new.title || ' - ' || new.url);
    end if;
  end if;
  return null;
end $$;

drop trigger if exists talent_notes_log on public.talent_notes;
create trigger talent_notes_log after insert or update or delete on public.talent_notes for each row execute function public.talent_log_change();
drop trigger if exists talent_facts_log on public.talent_facts;
create trigger talent_facts_log after insert or update or delete on public.talent_facts for each row execute function public.talent_log_change();
drop trigger if exists talent_vods_log on public.talent_vods;
create trigger talent_vods_log after insert or update or delete on public.talent_vods for each row execute function public.talent_log_change();
drop trigger if exists talent_clips_log on public.talent_clips;
create trigger talent_clips_log after insert or update or delete on public.talent_clips for each row execute function public.talent_log_change();
drop trigger if exists talent_sheets_log on public.talent_sheets;
create trigger talent_sheets_log after insert or update on public.talent_sheets for each row execute function public.talent_log_change();
drop trigger if exists talent_vetos_log on public.talent_vetos;
create trigger talent_vetos_log after insert or update or delete on public.talent_vetos for each row execute function public.talent_log_change();
drop trigger if exists talent_highlights_log on public.talent_highlights;
create trigger talent_highlights_log after insert or update on public.talent_highlights for each row execute function public.talent_log_change();

-- make someone admin by hand (their name as shown on the People page):
-- update public.talent_people set role = 'admin', role_by = 'by hand', role_at = now() where name = 'their name';
