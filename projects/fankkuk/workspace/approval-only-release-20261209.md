# 승인 칸만 먼저 내보내기 — 브랜치와 그 뒤 합치는 순서 (2026-12-09)

사용자 결정: 승인 칸(ab9556c3)만 따로 내보낸다. 별도 worktree 에서 만들고, 빌드·시험 전체 통과 뒤 알린다.
reset · rebase · amend · force push 는 쓰지 않는다. push 와 운영 DB 적용은 사용자가 한다.

## 브랜치

- 폴더: `C:/Users/PC/Desktop/dev/wt-approval-only` (git worktree)
- 브랜치: `fankkuk-approval-only-20261209` = 운영 커밋 `5df65b3b` + `b8883990`(ab9556c3 을 cherry-pick -x 로 얹은 것)
- 충돌 없이 얹혔다 — 승인 칸 커밋이 바꾼 파일 열 개를 5df65b3b 뒤 다른 커밋이 건드리지 않았다.
- 그 폴더에서 시험용으로 바꾼 것(커밋 안 함, 내보내지 않음): `supabase/config.toml`(별도 로컬 DB 이름·포트), `supabase/seed-wt.sql`, 메일 확인 포트 세 시험 파일, 개발용 키 파일.
  push 는 커밋만 올라가므로 이것들은 나가지 않는다. 확인이 끝나면 되돌리고 worktree 를 지운다.

## 내보내기 (사용자)

1. 운영 DB 에 `20261209000100_admin_payment_approval.sql` 적용(SQL Editor) → `npx supabase migration repair --status applied 20261209000100 --linked`
2. `git push origin fankkuk-approval-only-20261209:main` — 원격 main 이 5df65b3b 에서 앞으로만 나아가므로 일반 push 다.

## 그 뒤 로컬 main 의 나머지를 내보내는 순서

로컬 main 에는 같은 변경이 다른 커밋(ab9556c3)으로 들어 있다. 원격과 로컬이 갈라진 상태가 된다.

1. **push 직후 바로 합친다(추천)**: 로컬 main 에서 `git fetch origin` → `git merge origin/main`(병합 커밋 하나).
   - 두 쪽이 같은 줄을 같은 내용으로 바꿨으므로 충돌이 나지 않는다.
   - 다만 ab9556c3 뒤에 로컬에서 같은 줄을 다시 고쳤다면 그 자리는 충돌한다. 그때는 로컬 쪽을 고른다 — 로컬 쪽이 승인 칸 위에 더 고친 것이기 때문이다.
   - 충돌이 날 수 있는 파일(대시보드 1차 작업이 고칠 예정): `src/widgets/admin-payments/ui/payments-panel.tsx`, `src/entities/payment/model/payment-rows.ts`, `docs/specs/admin-console.md`, `tests/integration/admin-refund-db.integration.test.ts`.
   - 그래서 대시보드 작업이 이 파일들을 고치기 전에 합치는 것이 가장 깔끔하다.
2. **나머지 마이그레이션을 운영 DB 에**: 아직 운영에 없는 것은 20261208000100(배너 — 기존 배너를 종료로 바꿈) · 20261208000200 · 20261208000400 · 20261208000500(선물함 표에 칸 추가·기존 줄 채움) · 그 뒤에 생기는 것(다른 세션의 20261209000300, 대시보드 1차의 새 함수).
   - 20261209000100 이 운영 기록표에 「적용」으로 있으므로, 이때는 `db push` 가 빠진 것만 이름 순서대로 적용한다.
   - 배너·선물함 둘은 기존 데이터에 닿으니 따로 확인한 뒤 적용한다.
3. **그다음 `git push`**(로컬 main → 원격 main). 병합 커밋이 원격 main 을 품고 있어 일반 push 다.

## 통합 시험 기록

- 1차(01:06~02:17): 2,795개 중 2,281 실패 — 무효. SQL 을 직접 넣는 시험 도우미가 컨테이너 이름 `supabase_db_fankkuk`(평소 로컬 DB)를 고정해 쓰고 있어, API 는 시험용 DB 로, 직접 SQL 은 평소 로컬 DB 로 갈라져 들어갔다(「요금이 바뀌었다」 999건·「시험 계정 로그인 실패」 284건 등). 개발 서버 주소도 기본 3000(평소 서버)이었다.
  - 그 사이 평소 로컬 DB(`supabase_db_fankkuk`)에 시험 데이터 일부가 들어가거나 시험 정리가 돌았을 수 있다 — 로컬 시험 데이터뿐이고 운영과는 무관하다.
- 2차: worktree 의 시험 파일 7개에서 컨테이너 이름을 `supabase_db_fankkuk-wt` 로 바꾸고(커밋 안 함), `FK_TEST_APP_URL=http://localhost:3400` 으로 다시 돌린다.
- 2차는 시작 정리에서 멈췄다 — 시험용 DB 에 개인정보 구역(`pii`)이 없다. 이 구역은 `supabase/manual/` 수동 SQL 로만 생기고 로컬에도 사람이 적용한다. 시험용 DB 전용 적용 스크립트(컨테이너 이름만 바꾼 사본, 주소가 56321 이 아니거나 pii 가 이미 있으면 아무것도 안 하고 멈춤)를 사용자에게 넘겼다 → 적용 뒤 3차.
- 다음에 worktree 로 시험할 때 같은 일이 없게 BACKLOG 에 등재했다(컨테이너 이름을 설정에서 읽기).
- 3차(11:55~13:28): 2,795개 중 503 실패. 「요금이 바뀌었다」 410건이 시험 시작부터 03:18 까지만 나고 요금 관리 시험(admin-pricing-guards)이 돈 03:19 뒤로는 0건 — 1차 무효 실행이 시험용 DB 요금표를 바꿔 둔 채 남긴 것으로 본다(끝난 뒤 요금 6,900·주문 등록 정상 확인).
- **중단(2026-12-09 13시대)**: 승인 칸 ab9556c3 이 main 전체 사인오프(review 74절)와 함께 이미 운영에 나갔다(push 5df65b3b..8a787a55, `git merge-base --is-ancestor ab9556c3 origin/main` 참). 따로 내보낼 일이 없어져 실패 파일 재실행·시험용 서버(3400)를 멈추고 시험용 DB 를 껐다(`supabase stop`, 데이터 보존). 브랜치·worktree 정리는 사용자 확인 뒤.
- **정리(사용자 「지운다」, 순서 지정)**: ① 3차에서 원인을 못 가린 결제·환불 목록 시험 2개(INV-K1 S1 환불 금액 · INV-R11 역조공 줄)를 main·평소 로컬 DB 에서 돌려 2/2 통과 → 시험용 DB 오염 탓으로 기록. ② worktree 의 커밋 안 된 변경은 시험 환경용뿐(시험 파일 10개 DB 이름·메일 포트, config.toml 포트·이름, seed-wt.sql, 키 사본 셋) — 코드 변경 없음. ③ 시험용 DB `fankkuk-wt` 저장 공간까지 삭제(`supabase stop --no-backup`, 컨테이너·볼륨 0) · 브랜치 `fankkuk-approval-only-20261209` 삭제(원격에 없었음, ab9556c3 이 origin/main 에 있음 확인) · worktree 등록 해제. 폴더는 `git worktree remove` 가 Windows 에서 지우지 못해 남았고, 통째 삭제는 보호 훅이 막아 사용자에게 명령을 넘겼다.
