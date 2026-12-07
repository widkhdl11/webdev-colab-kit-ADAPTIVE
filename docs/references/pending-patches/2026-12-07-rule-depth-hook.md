# 붙이는 법 — 규칙·feedback 메모를 쓰는 순간 「적용 깊이」 줄을 검사한다 (2026-12-07)

`.claude/settings.json` 은 보호 파일이라 사용자가 직접 붙인다. 붙일 내용 전부는 옆 파일
`2026-12-07-rule-depth-hook.patch` 다(한 파일, 4줄 추가). 판정은 `scripts/check-rule-depth-hook.mjs` 가 한다.

12-04 에 진단한 훅 개선(검사 결과 캐시·시안 폴더 제외)은 같이 묶지 않았다 — 이미 붙어 있다
(커밋 22aedb4d, `node scripts/check-graph-stop-project-reuse.mjs` 2026-12-07 재실행 결과 전부 통과).

## 무엇이 바뀌나

**지금:** 규칙을 추가할 때 적용 깊이를 적으라는 것은 CLAUDE.md 문장과 retro 절차에만 있다.
`node scripts/check-rule-depth.mjs` 를 손으로 돌려야 빠진 것이 보인다.

**붙인 뒤:** Edit·Write 가 끝날 때마다 고친 파일을 본다. `.claude/rules/*.md` 이거나 메모리 폴더의
`type: feedback` 메모인데 `적용 깊이:` 줄이 없거나, 값이 CLAUDE.md 「표면별 판단」 표의 행 이름(또는 `전부`)이
아니면 exit 2 로 알린다. 편집은 이미 끝났으니 막는 것이 아니라 모델에게 바로 고치라고 알리는 것이다.
그 밖의 파일은 아무 말 없이 지나간다. 행 이름은 스크립트에 적혀 있지 않고 매번 표에서 읽는다.

## 붙이기 전에 — 실패하는지 본다

```
node scripts/check-rule-depth-hook.mjs
```

2026-12-07 실행 결과 `실패 5건`(H1~H5 전부 — 훅이 등록돼 있지 않다).

## 붙이기

```
git apply docs/references/pending-patches/2026-12-07-rule-depth-hook.patch
```

`git apply --check` 는 2026-12-07 현재 레포에서 통과했다.

## 붙인 뒤에 — 통과하는지 본다

```
node scripts/check-rule-depth-hook.mjs
node scripts/check-rule-depth.mjs
node scripts/check-hooks.mjs
```

첫 줄은 `전부 통과 (5개)` 가 나와야 한다 — 패치를 붙인 사본으로 2026-12-07 에 확인했다.
둘째 줄은 지금 레포의 규칙 11개·feedback 메모 41개를 보고 통과한다. 셋째 줄은 기존 보호 훅 검사로, 이 패치와 무관하게 통과해야 한다.

### 검사가 무엇을 보는가

- H1·H2 — settings.json 의 편집 뒤 훅에 이 검사가 있고, Write·Edit 둘 다에 걸리는지
- H3 — **깊이 줄을 일부러 뺀 메모를 임시 폴더에 심고**, settings.json 에 적힌 명령을 그대로 실행해 exit 2 로 잡히는지.
  등록만 보고 통과시키면 경로가 틀린 훅도 통과하기 때문에 실제로 실행한다
- H4 — 맞는 메모는 통과하는지 / H5 — 규칙·메모가 아닌 파일은 조용히 지나가는지

검사 본체의 자체 시험: `node scripts/check-rule-depth.mjs --self-test` (9개 — 깊이 줄 없음·표에 없는 행 이름을 심어 잡히는지,
표를 못 읽으면 조용히 통과하지 않고 실패하는지 포함).

## 한쪽만 붙었을 때

고치는 보호 파일은 settings.json 하나다. 부르는 스크립트(`scripts/check-rule-depth-on-edit.mjs`·`check-rule-depth.mjs`)는
보호 파일이 아니라 패치보다 먼저 커밋돼 있다.

| 상태 | 동작 |
|---|---|
| 패치 안 붙임 | 지금과 같다. 검사는 손으로·retro 에서만 돈다 |
| 패치 붙임 | 편집마다 검사 |
| 패치는 붙었는데 스크립트가 없는 사본(옛 커밋) | node 가 모듈을 못 찾아 exit 1 — 편집 뒤 훅의 exit 1 은 막지 않고 오류만 보인다. 검사가 덜 도는 쪽으로만 틀린다 |

## 붙인 뒤 할 일 (모델)

`scripts/check-rule-depth-on-edit.mjs` 의 `@check-role: pending` 을 `standing` 으로 바꾸고, harness-backlog 의
「작업 깊이 판정이 모델의 선언 한 줄에만 있고」 항목을 졸업시킨다.

## 되돌리기

```
git apply -R docs/references/pending-patches/2026-12-07-rule-depth-hook.patch
```
