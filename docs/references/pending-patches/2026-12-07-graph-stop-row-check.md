# 붙이는 법 — 턴 끝에 「적은 행」과 「고친 파일」을 대조한다 (2026-12-07)

`gates/graph-stop.mjs` 는 보호 파일이라 사용자가 직접 붙인다. 패치는 둘이고 판정은 `scripts/check-graph-stop-row-check.mjs` 가 한다.

| 지금 상태 | 붙일 파일 |
|---|---|
| 첫 판 블록이 이미 붙어 있다(2026-12-07 오후 상태) | `2026-12-07-graph-stop-row-check-upgrade.patch` — 첫 판 블록을 새 블록으로 바꾼다 |
| 아무것도 안 붙었다(커밋된 graph-stop) | `2026-12-07-graph-stop-row-check.patch` — 파일 끝에 새 블록을 붙인다 |

첫 판과 새 판의 차이: 검사 스크립트가 없거나 예외로 죽었을 때 첫 판은 경고를 stderr 에 쓰고 exit 0 으로 끝났다.
Stop 훅이 exit 0 이면 stderr 는 사용자 화면에도 모델에게도 가지 않는다(Claude Code 훅 문서: "Claude never sees stderr from a hook that exits 0").
그래서 건너뛴 사실이 아무 데도 안 남았다. 새 판은 `report/row-check-skips.jsonl` 에 한 줄 남기고 exit 1 로 끝난다 —
exit 1 은 막지 않는 오류라 턴은 끝나고, 「훅 실패」 알림으로 화면에 뜬다.
결정 근거: 결정 카드 fankkuk-20261207-1-d2(사용자 「고쳐서 진행」 — 3번 추천대로 + 행을 안 적은 턴 실패 + 기준 옮길 때 뺀 파일 기록 + 약관 파일·메일 폴더 단위 목록).

## 무엇이 바뀌나

턴이 끝날 때 `scripts/check-row-vs-diff.mjs --project <활성 프로젝트>` 를 부른다. 그 스크립트가 판정 실패를 내면
(종료 코드 1 과 표지 줄 `[row-vs-diff/FAIL]`) 턴을 막는다. 막는 경우:

- 행을 적지 않았는데 이 세션이 화면 파일(`src/` 아래 .tsx·.css)을 고쳤다 — 행 기록이 없을 때는 편집 기록에서 이 세션이 오늘 Edit·Write 한 파일만 본다(Bash 로 고친 파일은 못 본다)
- 「얇은 수정」으로 적었는데 토큰 파일 / 둘 이상 화면이 쓰는 컴포넌트·CSS / 결제·금액 화면 / 약관·개인정보처리방침·메일·알림톡 본문(`docs/copy/` 의 `source:` 목록)을 고쳤다
- `source:` 목록에 적힌 경로가 실제로 없다

행은 `node scripts/report-note.mjs ... --row "<행 이름>"` 으로 적는다. 다시 적으면 그때 이미 바뀌어 있던 파일을 대조에서 빼고,
뺀 파일 이름을 `report/row-log.jsonl` 에 남긴다. 하루치는 `node scripts/check-row-vs-diff.mjs --day YYYY-MM-DD` 로 모은다.

**늘어나는 시간:** 팬꾹 실측 0.01~0.1초(행 기록 없음), 「얇은 수정」으로 적은 턴은 화면 그래프 계산 포함 약 0.5초.

## 붙이기 전에 — 실패하는지 본다

```
node scripts/check-graph-stop-row-check.mjs
```

- 아무것도 안 붙은 상태: `실패 9건`(블록이 없어 전부 실패)
- 첫 판이 붙은 상태: `실패 4건`(G5~G8 — 건너뛸 때 exit 0 이고 기록이 0줄). 2026-12-07 레포에서 실제로 이렇게 나왔다

## 붙이기

```
# 첫 판이 붙어 있으면
git apply docs/references/pending-patches/2026-12-07-graph-stop-row-check-upgrade.patch
# 아무것도 안 붙었으면
git apply docs/references/pending-patches/2026-12-07-graph-stop-row-check.patch
```

## 붙인 뒤에 — 통과하는지 본다

```
node scripts/check-graph-stop-row-check.mjs
node scripts/check-row-vs-diff.mjs --self-test
```

첫 줄 `전부 통과 (9개)`, 둘째 줄 `전부 통과 (15개)` — 갱신 패치를 붙인 사본으로 2026-12-07 에 확인했다.
건너뛴 턴은 `node scripts/check-row-vs-diff.mjs --day YYYY-MM-DD` 끝에 「행 대조를 건너뛴 턴 N건」으로 모인다.

### 검사가 무엇을 보는가

graph-stop 전체를 돌리지 않는다(게이트 전체라 몇 분 걸린다). 대신 **지금 붙어 있는 graph-stop.mjs 에서 블록의 글자를 그대로 떼어**
임시 폴더에서 가짜 행 대조 스크립트와 맞물려 돌린다.

- G1·G2 블록이 있고, 활성 프로젝트로 `check-row-vs-diff.mjs` 를 부르는가
- G3 가짜 스크립트가 판정 실패를 내면 턴을 막는가(exit 2) — **위반을 심어 잡히는지 보는 항목**
- G4 통과하면 막지 않는가
- G5·G6 스크립트가 없으면 막지 않고 exit 1 + `[row-vs-diff/SKIP]` 경고, 기록 파일에 한 줄
- G7·G8 스크립트가 예외로 죽으면(exit 1 이지만 표지 없음) 같은 처리, 기록 한 줄 더
- G9 `--project <활성 프로젝트>` 를 넘기는가

예외로 죽는 경우는 처음 판정에서 실제로 실패했다 — node 가 예외로 죽어도 exit 1 이라 판정 실패와 구별되지 않았다. 그래서 표지 줄을 같이 보게 고쳤다.

## 한쪽만 붙었을 때

| 상태 | 동작 |
|---|---|
| 패치 안 붙임 | 지금과 같다. 행 대조는 손으로만 돈다 |
| 패치 붙음 + 스크립트 있음 | 턴마다 대조 |
| 패치 붙음 + 스크립트 없음(옛 사본) | 「검사 스크립트가 없다」 — 턴은 안 막히고, 훅 실패 알림이 뜨고, 기록 한 줄 |
| 패치 붙음 + 스크립트가 예외로 죽음 | 「돌지 못했다」 — 같은 처리 |

어느 조합에서도 엉뚱하게 턴을 막는 쪽으로 틀리지 않는다. 덜 검사하는 쪽으로만 틀리고, 그때는 화면과 기록에 남는다.

주의: 건너뛰는 턴은 graph-stop 이 exit 1 로 끝난다. 블록이 파일 맨 끝이라 그 뒤에 할 일은 없다 — 블록 위에 무엇을 덧붙이면 이 순서를 다시 본다.

## 못 잡는 것

- Bash(sed 등)로 고친 화면 파일은 행 기록이 없을 때 안 잡힌다 — 편집 기록에 파일 경로가 남지 않는다
- 행을 적은 뒤 다른 세션이 커밋한 파일은 이 세션의 변경으로 잡힌다 — 실패 메시지에 파일이 보이면, 내 것이 아닐 때 다시 적어(--row) 기준을 옮긴다(옮긴 기록은 남는다)
- 둘 이상 화면 판정은 .tsx·.css 에만 건다 — 여러 화면이 쓰는 문구 상수(.ts)는 안 걸린다

## 되돌리기

```
git apply -R docs/references/pending-patches/2026-12-07-graph-stop-row-check-upgrade.patch   # 첫 판으로
git apply -R docs/references/pending-patches/2026-12-07-graph-stop-row-check.patch           # 새 판에서 아예 없는 상태로
```
