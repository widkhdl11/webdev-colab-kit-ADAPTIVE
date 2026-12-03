-- 이용 정지 리뷰 반영 (member-suspension INV-MS3) — 20261203000002 의 reject_for_suspended 에서 겹치는 검사 하나를 뺀다.
--
-- 팬에게 보내기(revgift_sends)는 보내는 사람(sender_id)과 그 사람의 크리에이터 행(creator_id)을 둘 다 봤다.
-- 보내기 줄을 넣는 곳은 register_revgift 하나이고, 거기서 creator_id 는 「profile_id = 보내는 사람」인 크리에이터 행이다 —
-- 그래서 creator_id 쪽 검사는 sender_id 검사와 늘 같은 답이다. sender_id 검사만 남긴다. 나머지 갈래는 그대로다.
--
-- INV-MS11(탈퇴 때 조치 기록의 사유 글)은 바꾸지 않는다 — 1:1 문의도 탈퇴 때 글쓴이 칸만 가명 계정으로 옮기고 본문은 그대로 둔다(withdraw_account_core).

create or replace function public.reject_for_suspended()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'orders' then
    if public.account_suspended(new.fan_id) then
      raise exception '이용 정지된 회원' using errcode = 'FKM01';
    end if;
    if exists (select 1 from public.creators c where c.id = new.creator_id and public.account_suspended(c.profile_id)) then
      raise exception '받을 수 없는 크리에이터' using errcode = '22023';
    end if;
  elsif tg_table_name = 'revgift_sends' then
    if public.account_suspended(new.sender_id) then
      raise exception '이용 정지된 회원' using errcode = 'FKM01';
    end if;
  elsif tg_table_name = 'revgift_shares' then
    -- 스펙에 정한 것이 없어 더 막는 쪽으로 — 정지된 팬 앞으로 새 몫을 만들지 않는다
    if public.account_suspended(new.fan_id) then
      raise exception '이용 정지된 회원' using errcode = 'FKM01';
    end if;
  elsif tg_table_name = 'revgift_box_applications' then
    -- 새 신청, 또는 신청 취소(withdrawn)한 줄을 다시 신청으로 바꿀 때만. 대기 → 신청 같은 자동 처리는 그대로(INV-MS4·MS6)
    if tg_op = 'UPDATE' and old.status is distinct from 'withdrawn' then
      return new;
    end if;
    if new.status in ('applied', 'waitlisted') and (
         public.account_suspended(new.fan_id)
         or exists (select 1 from public.revgift_boxes b join public.creators c on c.id = b.creator_id
                    where b.id = new.box_id and public.account_suspended(c.profile_id))) then
      raise exception '이용 정지된 회원' using errcode = 'FKM01';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.reject_for_suspended() from public, anon, authenticated;
