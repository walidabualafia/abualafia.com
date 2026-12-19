-- Run in a project dedicated to this household. No direct table or schema access for API roles.
create schema if not exists bobby_private;
revoke all on schema bobby_private from public, anon, authenticated;
create table if not exists bobby_private.members (
  display_name text primary key,
  key_hash bytea unique not null,
  enabled boolean not null default true
);
create table if not exists bobby_private.household (
  singleton boolean primary key default true check (singleton),
  rev bigint not null default 1,
  profile jsonb not null
);
create table if not exists bobby_private.entries (
  id text primary key,
  rev bigint not null default 1,
  version integer not null check (version>0),
  payload jsonb not null check (jsonb_typeof(payload)='object')
);
alter table bobby_private.members enable row level security;
alter table bobby_private.household enable row level security;
alter table bobby_private.entries enable row level security;
revoke all on all tables in schema bobby_private from public, anon, authenticated;
create index if not exists entries_rev on bobby_private.entries (rev);
create unique index if not exists one_timer_each on bobby_private.entries ((payload->>'kind')) where payload->>'active'='true';

-- A single narrow, explicitly authorized operation. The public API key is not a household credential.
create or replace function bobby_private.sync(
  access_code text, since_rev bigint default 0, change_item jsonb default null, remove_item boolean default false
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $bobby$
declare
  caregiver text;
  profile_data jsonb;
  current_rev bigint;
  record_key text;
  expected integer;
  body jsonb;
  existing bobby_private.entries%rowtype;
  results jsonb;
begin
  if auth.uid() is not null or coalesce(current_setting('request.method',true),'POST') <> 'POST'
     or access_code is null or access_code !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('error','denied');
  end if;
  select m.display_name into caregiver from bobby_private.members m
   where m.enabled and m.key_hash=sha256(convert_to(access_code,'utf8'));
  if caregiver is null then return jsonb_build_object('error','denied'); end if;

  if change_item is not null then
    record_key := change_item->>'id';
    if record_key is null or record_key !~ '^(history-[0-9]{1,10}|[a-f0-9-]{36}|routine)$'
       or jsonb_typeof(change_item)<>'object' or octet_length(change_item::text)>24000
       or coalesce(change_item->>'version','') !~ '^[0-9]{1,9}$' then
      return jsonb_build_object('error','invalid');
    end if;
    expected := (change_item->>'version')::integer;
    if remove_item and (record_key='routine' or expected=0) then
      return jsonb_build_object('error','invalid');
    end if;
    body := case when remove_item then '{"deleted":true}'::jsonb
      else change_item - 'id' - 'version' - 'deleted' end;
    if not remove_item then
      if record_key='routine' then
        if coalesce(jsonb_typeof(body->'meals'),'')<>'array' or jsonb_array_length(body->'meals') not between 1 and 6
           or not (body ?& array['gap','after','food','command','train','walk','bed'])
           or body ? 'kind' or body ? 'active' then
          return jsonb_build_object('error','invalid');
        end if;
      elsif coalesce(body->>'kind','') not in ('meal','potty','accident','crate','sleep','walk','training','symptom','vet','weight','note','reminder')
        or coalesce(body->>'day','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        or coalesce(body->>'time','invalid') !~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'
        or not exists(select 1 from bobby_private.members where display_name=body->>'by')
        or (body->>'active'='true' and body->>'kind' not in ('crate','sleep','walk')) then
        return jsonb_build_object('error','invalid');
      end if;
    end if;
    -- Serialize writes, including two simultaneous attempts to start the same timer.
    perform 1 from bobby_private.household where singleton for update;
    select * into existing from bobby_private.entries where id=record_key;
    if existing.version=expected+1 and existing.payload=body then
      null; -- retry after losing connection while waiting for a commit
    elsif coalesce(existing.version,0)<>expected or existing.payload->>'deleted'='true' then
      return jsonb_build_object('error','changed');
    elsif body->>'active'='true' and exists(select 1 from bobby_private.entries e
        where e.id<>record_key and e.payload->>'active'='true' and e.payload->>'kind'=body->>'kind') then
      return jsonb_build_object('error','timer');
    else
      update bobby_private.household set rev=rev+1 where singleton returning rev into current_rev;
      insert into bobby_private.entries (id,rev,version,payload)
        values (record_key,current_rev,expected+1,body)
        on conflict(id) do update set rev=excluded.rev,version=excluded.version,payload=excluded.payload;
    end if;
  end if;
  select rev,profile into current_rev,profile_data from bobby_private.household where singleton;
  select coalesce(jsonb_agg(e.payload||jsonb_build_object('id',e.id,'version',e.version)),'[]'::jsonb)
    into results from bobby_private.entries e
    where e.rev>coalesce(since_rev,0) or e.id=record_key or since_rev>current_rev;
  return jsonb_build_object('person',caregiver,'cursor',current_rev,'items',results,'profile',profile_data);
end;
$bobby$;
revoke all on function bobby_private.sync(text,bigint,jsonb,boolean) from public,anon,authenticated;
grant usage on schema bobby_private to anon;
grant execute on function bobby_private.sync(text,bigint,jsonb,boolean) to anon;

-- Only this invoker wrapper is exposed to the data API.
create or replace function public.bobby_sync(
  access_code text, since_rev bigint default 0, change_item jsonb default null, remove_item boolean default false
) returns jsonb language sql volatile security invoker set search_path = ''
as $rpc$
  select bobby_private.sync(access_code, since_rev, change_item, remove_item);
$rpc$;
revoke all on function public.bobby_sync(text,bigint,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.bobby_sync(text,bigint,jsonb,boolean) to anon;
notify pgrst,'reload schema';
