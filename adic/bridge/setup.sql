-- Supabase SQL Editor에서 전용 프로젝트에 한 번 실행합니다.
-- 관리자 이메일과 접수 기간은 운영자가 아래 예시에 따라 설정합니다.
begin;
create schema if not exists bridge_private;
revoke all on schema bridge_private from public;
grant usage on schema bridge_private to anon, authenticated;
create table bridge_private.admin_emails (email text primary key);
alter table bridge_private.admin_emails enable row level security;
revoke all on bridge_private.admin_emails from public, anon, authenticated;
-- 관리자 이메일을 소문자로 등록하세요.
-- insert into bridge_private.admin_emails(email) values ('admin@example.com');

create table if not exists public.bridge_intake_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  accept_until date
);
alter table public.bridge_intake_settings enable row level security;
revoke all on public.bridge_intake_settings from public, anon, authenticated;
insert into public.bridge_intake_settings(singleton, enabled) values (true, false)
  on conflict (singleton) do nothing;

create table if not exists public.bridge_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  payload jsonb not null,
  status text not null default '접수' check (status in ('접수','검토 중','승인','보완 요청','종료')),
  note text not null default '' check (char_length(note) <= 5000)
);
alter table public.bridge_applications enable row level security;
revoke all on public.bridge_applications from public, anon, authenticated;
grant select, delete on public.bridge_applications to authenticated;
grant update (status, note) on public.bridge_applications to authenticated;

create function bridge_private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select auth.jwt())->'amr' @> '[{"method":"otp"}]'::jsonb
  or (select auth.jwt())->'amr' @> '[{"method":"magiclink"}]'::jsonb, false) and exists (
  select 1 from auth.users u join bridge_private.admin_emails a on lower(u.email) = a.email
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
) $$;
revoke all on function bridge_private.is_admin() from public;
grant execute on function bridge_private.is_admin() to authenticated;
create function public.bridge_is_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select bridge_private.is_admin() $$;
revoke all on function public.bridge_is_admin() from public, anon, authenticated;
grant execute on function public.bridge_is_admin() to authenticated;

drop policy if exists bridge_admin_read on public.bridge_applications;
create policy bridge_admin_read on public.bridge_applications for select to authenticated
  using ((select public.bridge_is_admin()));
drop policy if exists bridge_admin_update on public.bridge_applications;
create policy bridge_admin_update on public.bridge_applications for update to authenticated
  using ((select public.bridge_is_admin())) with check ((select public.bridge_is_admin()));
drop policy if exists bridge_admin_delete on public.bridge_applications;
create policy bridge_admin_delete on public.bridge_applications for delete to authenticated
  using ((select public.bridge_is_admin()));

-- 공개 신청 전용 함수는 검증한 필드만 저장하고 접수번호만 반환합니다.
create function bridge_private.submit_application(p_payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  k text;
  clean jsonb := '{}'::jsonb;
  contact_email text;
  new_id uuid;
begin
  if not exists (select 1 from public.bridge_intake_settings
      where singleton and enabled
        and (accept_until is null or (now() at time zone 'Asia/Seoul')::date <= accept_until)) then
    raise exception 'intake closed';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or pg_column_size(p_payload) > 12000 then
    raise exception 'invalid application';
  end if;
  foreach k in array array['companyName','representative','registrationNumber','employees','address','contactName','position','phone','email'] loop
    if jsonb_typeof(p_payload -> k) is distinct from 'string'
       or coalesce(char_length(btrim(p_payload ->> k)),0) = 0
       or char_length(p_payload ->> k) > (case when k = 'address' then 200 when k = 'email' then 254 else 100 end) then
      raise exception 'invalid application';
    end if;
    clean := clean || jsonb_build_object(k, btrim(p_payload ->> k));
  end loop;
  if (clean ->> 'registrationNumber') !~ '^[0-9]{3}-?[0-9]{2}-?[0-9]{5}$'
     or (clean ->> 'employees') !~ '^[0-9]{1,6}$'
     or (clean ->> 'employees')::integer not between 1 and 100000
     or (clean ->> 'email') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or (p_payload -> 'consent') is distinct from 'true'::jsonb
     or (p_payload -> 'terms') is distinct from 'true'::jsonb then
    raise exception 'invalid application';
  end if;
  if jsonb_typeof(p_payload -> 'areas') is distinct from 'array' then raise exception 'invalid areas'; end if;
  if jsonb_array_length(p_payload -> 'areas') not between 1 and 9
     or exists (select 1 from jsonb_array_elements(p_payload -> 'areas') a
       where jsonb_typeof(a) <> 'string' or (a #>> '{}') not in
         ('광고','홍보(PR)','마케팅','미디어·매체','광고제작','디자인·영상','광고주','AI 마케팅 솔루션','기타')) then
    raise exception 'invalid areas';
  end if;
  if (p_payload -> 'areas') @> '["기타"]'::jsonb then
    if jsonb_typeof(p_payload -> 'otherArea') is distinct from 'string'
       or coalesce(char_length(btrim(p_payload ->> 'otherArea')),0) not between 1 and 100 then
      raise exception 'invalid other area';
    end if;
    clean := clean || jsonb_build_object('otherArea',btrim(p_payload ->> 'otherArea'));
  end if;
  clean := clean || jsonb_build_object('areas',p_payload -> 'areas','consent',true,'terms',true);
  contact_email := lower(clean ->> 'email');
  perform pg_advisory_xact_lock(hashtextextended(contact_email,0));
  if (select count(*) from public.bridge_applications
      where lower(payload ->> 'email') = contact_email and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'submission limit';
  end if;
  insert into public.bridge_applications(payload) values(clean) returning id into new_id;
  return new_id;
end;
$$;
revoke all on function bridge_private.submit_application(jsonb) from public;
grant execute on function bridge_private.submit_application(jsonb) to anon, authenticated;
create function public.submit_bridge_application(p_payload jsonb)
returns uuid language sql security invoker set search_path = ''
as $$ select bridge_private.submit_application(p_payload) $$;
revoke all on function public.submit_bridge_application(jsonb) from public, anon, authenticated;
grant execute on function public.submit_bridge_application(jsonb) to anon, authenticated;

-- 실제 접수 기간에 맞춰 실행하세요.
-- update public.bridge_intake_settings set enabled = true, accept_until = date '2026-12-31' where singleton;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('bridge_purge_expired', '15 18 * * *',
  $job$delete from public.bridge_applications where created_at < now() - interval '5 years'$job$);
commit;
