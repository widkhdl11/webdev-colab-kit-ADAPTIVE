# 붙이는 법 — 얇은 수정만 바뀌었으면 보안 리뷰어 대신 캡처 확인으로 사인오프한다 (2026-12-07)

`gates/graph-stop.mjs` 는 보호 파일이라 사용자가 직접 붙인다. 붙일 내용은 옆 파일 `2026-12-07-thin-signoff.patch`(한 파일,
`signoffCheck` 함수와 그 바로 위만 고친다)다. 판정은 `scripts/check-graph-stop-thin.mjs` 가 한다.
결정 근거: 결정 카드 fankkuk-20261207-1-d4(조건 1~4 + 개인정보 화면 제외 + 바뀐 줄의 위험 코드)·d5(개인정보 화면은 두 방식 모두, 위험 코드 다섯 묶음 추가).

## 무엇이 바뀌나

지금은 위험 표면을 프로젝트 전체 코드에서 찾기 때문에, 팬꾹은 문구 하나만 고쳐도 사인오프에 `security-reviewer` 가 있어야 한다.
패치를 붙이면 `review.md` 에 아래처럼 적은 사인오프도 받는다.

```
status: passed
basis: <해시>
reviewers: [capture-check]
basis_commit: <마지막 정식 사인오프 커밋>
```

이때 graph-stop 이 `scripts/check-thin-signoff.mjs --project <p> --basis-commit <커밋>` 을 부르고, 통과할 때만 security-reviewer 요구를 건너뛴다.
통과 조건은 basis_commit 이후 `src` 에서 바뀐 파일(커밋된 것·안 된 것·새 파일)이 전부 아래를 만족하는 것이다.

1. .tsx 또는 .css
2. `src/app/api/` 밖
3. `"use server"` 가 없고 서버 전용 모듈(server-only·next/headers·DB 서버/관리자 연결·세션 쿠키)을 가져오지 않음
4. 위험 표면 게이트가 어느 표면으로도 안 잡음 — 패턴은 `gates/run-gates.mjs` 의 것을 그대로 읽는다
5. 개인정보 화면이 아님 — 주소·실명·전화번호·송장번호 필드를 쓰는 모듈에 import 로 닿거나, 화면 파일 안에 그 필드 이름이 나오면 개인정보 화면
6. 새로 들어간 줄에 위험 코드가 없음 — 목록은 `scripts/check-thin-signoff.mjs` 의 `RISKY_CODE` 한 곳에 있다

그리고 basis_commit 의 review.md 가 status: passed 이고 reviewers 에 security-reviewer 가 있어야 한다(캡처 확인끼리 이어 붙이지 못한다).

팬꾹 실측(2026-12-07): 지금 마지막 정식 사인오프(a8f76db8) 기준 바뀐 파일 0개 → 통과 0.13초.
46개 파일이 바뀐 옛 커밋 기준 → 17건을 잡아 거부, 1.6초. 한 턴에 판정이 두 번 돌아도 같은 커밋이면 한 번만 계산한다.

## 붙이기 전에 — 실패하는지 본다

```
node scripts/check-graph-stop-thin.mjs
```

2026-12-07 실행 결과 `실패 10건`(함수가 없어 전부 실패).

## 붙이기

```
git apply docs/references/pending-patches/2026-12-07-thin-signoff.patch
```

행 대조 패치(첫 판이든 갱신이든)와 고치는 자리가 겹치지 않는다. 순서와 출발 상태를 바꿔 네 가지로 붙여 봤고 결과 파일이 모두 같았다.

## 붙인 뒤에 — 통과하는지 본다

```
node scripts/check-graph-stop-thin.mjs
node scripts/check-thin-signoff.mjs --self-test
```

첫 줄 `전부 통과 (10개)`, 둘째 줄 `전부 통과 (19개)` — 패치를 붙인 사본으로 2026-12-07 에 확인했다.

### 검사가 무엇을 보는가

- `check-graph-stop-thin.mjs` — 지금 붙어 있는 graph-stop.mjs 에서 `thinSignoff` 함수 글자를 떼어 가짜 판정 스크립트와 맞물려 돌린다.
  판정이 「허용 목록 밖 파일이 섞였다」를 내면 거부하고 그 파일을 이유로 보이는지(**위반을 심어 잡히는지 보는 항목**),
  스크립트가 없거나 죽으면 거부하는지, capture-check 가 없거나 basis_commit 이 없으면 스크립트를 부르지도 않고 거부하는지 본다.
- `check-thin-signoff.mjs --self-test` — 임시 레포에서 조건 1~6을 하나씩 어긴 변경을 심는다. 사용자가 요구한 셋:
  「허용 목록 밖 파일(.ts) 하나가 섞임 → 실패」, 「개인정보 모듈에 닿는 화면 하나가 섞임 → 실패」·「개인정보 필드를 props 로 그리는 화면 → 실패」,
  「바뀐 줄에 fetch( / dangerouslySetInnerHTML / 환경 변수 / <iframe → 실패」. 반대로 원래 있던 위험 코드는 다른 줄만 바뀌면 통과한다.
  각 조건을 하나씩 꺼 본 사본 열 개에서 해당 시험이 모두 실패했다 — 시험이 실제로 그 조건을 본다.

## 한쪽만 붙었을 때

| 상태 | 동작 |
|---|---|
| 패치 안 붙임 | 지금과 같다. capture-check 만 적은 사인오프는 「security-reviewer 가 없다」로 거부 |
| 패치 붙음 + 판정 스크립트 있음 | 조건을 만족하면 통과, 아니면 거부하고 어긴 파일을 이유로 보인다 |
| 패치 붙음 + 판정 스크립트 없음·예외 | 거부 — 지금처럼 security-reviewer 를 요구한다 |

어느 조합에서도 보안 리뷰 없이 통과하는 쪽으로 틀리지 않는다.

## 못 잡는 것

- 필드 이름 목록에 없는 이름으로 다루는 개인정보
- `src` 밖(마이그레이션·설정 파일)의 변경 — 사인오프 해시가 `src` 만 보므로 원래 이 판정 대상이 아니다
- push 전 검사(`check-push-signoff.mjs`)는 status·basis 만 대조하고 리뷰어 조건은 다시 보지 않는다 — 리뷰어 판정은 턴마다 graph-stop 이 한다

## 되돌리기

```
git apply -R docs/references/pending-patches/2026-12-07-thin-signoff.patch
```
