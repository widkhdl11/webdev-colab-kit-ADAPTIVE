-- 광고 배너 「누르면 가는 곳」을 선택 칸으로 (docs/specs/banners.md INV-Y3 2026-12-09 고침).
-- 사용자 「배너 이미지는 사이트가 올리는 이미지가 있고 광고용 이미지가 있다 … 화면 이동도 선택으로 입력하게 만들어줘」(2026-12-09).
-- 비운 링크 = 링크 없음(null) — 그림만 보이고 누를 수 없다. 값을 적으면 지금과 같은 검사(팬꾹 안 주소 또는 https 바깥 주소)를 그대로 받는다.
-- 주소 규칙 함수 banner_link_ok 는 바꾸지 않는다 — null 을 받지 않는 그 함수를 「비었거나 맞는 주소」로 감싸 표 제약과 저장 검사에 쓴다.
-- 기간 켜기/끄기는 화면만 바꾼다(끄면 시작 = 오늘, 끝 = 비움 — 지금 규칙 그대로). DB 는 이 파일의 링크만 바꾼다.
-- 오류 꼴: 22023 입력이 조건 밖(바뀌지 않음).

alter table public.banners alter column link drop not null;

alter table public.banners drop constraint if exists banners_link_ok;
alter table public.banners add constraint banners_link_ok check (link is null or public.banner_link_ok(link)); -- INV-Y3

-- 공통 검사 — 링크(INV-Y3)·기간(INV-Y2). 다듬은 링크를 돌려준다. 비었으면(null·빈칸만) null.
create or replace function public.banner_checked_link(p_link text, p_is_ad boolean, p_starts_on date, p_ends_on date)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_link text := nullif(public.banner_trim(p_link), '');
begin
  if v_link is not null and not public.banner_link_ok(v_link) then
    raise exception '누르면 가는 곳은 비우거나 팬꾹 주소 또는 https 주소다' using errcode = '22023';
  end if;
  if p_is_ad is null or p_starts_on is null or (p_ends_on is not null and p_ends_on < p_starts_on) then
    raise exception '끝 날짜는 시작 날짜보다 앞설 수 없다' using errcode = '22023';
  end if;
  return v_link;
end $$;
revoke all on function public.banner_checked_link(text, boolean, date, date) from public, anon, authenticated;
