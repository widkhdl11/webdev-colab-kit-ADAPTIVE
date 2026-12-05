-- 링크 아이디 예약어 — 팬에게 보내기 공개 소개(/fan-send)가 src/app 아래에 둔 첫 단계 이름 하나(INV-E2 S2c 가 잡음, 2026-12-05).
-- 지금 아이디 꼴(영소문자·숫자·밑줄)로는 만들 수 없는 이름이지만, 첫 단계 주소는 모두 예약어에 둔다(20261108000005 gift-boxes 와 같다).

insert into public.creator_handle_reserved (word)
values ('fan-send')
on conflict (word) do nothing;
