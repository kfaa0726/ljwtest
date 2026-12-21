-- Supabase SQL Editor에서 기존 KOSAC 프로젝트에 한 번 실행합니다.
-- 기존 KOSAC 테이블과 권한은 변경하지 않습니다.
begin;
create table if not exists public.adic_home_banners (
  singleton boolean primary key default true check (singleton),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 900000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.adic_home_banners enable row level security;
revoke all on public.adic_home_banners from public, anon, authenticated;
grant select on public.adic_home_banners to anon, authenticated;
grant update (data, revision, updated_at) on public.adic_home_banners to authenticated;
drop policy if exists adic_banners_read on public.adic_home_banners;
create policy adic_banners_read on public.adic_home_banners for select to anon, authenticated using (true);
drop policy if exists adic_banners_edit on public.adic_home_banners;
create policy adic_banners_edit on public.adic_home_banners for update to authenticated
  using ((select public.kosac_can_edit_pages())) with check ((select public.kosac_can_edit_pages()));
insert into public.adic_home_banners(singleton,data) values (true,'{
  "interval": 6000,
  "items": [
    {
      "id": "tv-archive",
      "category": "광고 아카이브",
      "title": "그때 그 TV 광고",
      "description": "1970년대부터 2010년까지, 시대를 담은 TV CF를 만나보세요.",
      "href": "#archive",
      "image": "./assets/banners/tv-archive.webp",
      "alt": "필름 릴 옆에 놓인 옛날 브라운관 TV",
      "active": true
    },
    {
      "id": "print-ads",
      "category": "해외광고",
      "title": "세계의 광고를 한눈에",
      "description": "해외 인쇄광고와 영상광고를 분야별로 살펴보세요.",
      "href": "./overseas/",
      "image": "./assets/banners/print-ads.webp",
      "alt": "다양한 인쇄광고가 실린 잡지와 종이 자료",
      "active": true
    },
    {
      "id": "talent-bridge",
      "category": "인재브릿지",
      "title": "중소기업 인재브릿지",
      "description": "참여기업과 채용공고를 확인하고 기업 참여를 신청하세요.",
      "href": "./bridge/",
      "image": "./assets/banners/talent-bridge.webp",
      "alt": "함께 자료를 검토하는 두 명의 광고 기획자",
      "active": true
    }
  ]
}'::jsonb)
  on conflict (singleton) do nothing;
commit;
