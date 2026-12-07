# 커밋 규약 — 언제 끊고 무엇을 한 덩어리로 묶나

커밋을 언제 끊을지·어떻게 나눌지·push 할지는 **`auto-decide` 등급**이다(결정층 2절의 살림 판단).
물어서 정하지 않는다. 이 문서는 그 자동 결정이 매번 같은 모양으로 나오게 하는 기준이다.

기준이 없으면 자동 결정이 곧 제멋대로가 된다 — 어떤 턴은 스무 파일이 한 커밋에 들어가고
어떤 턴은 안 들어간다. 그러면 나중에 "무엇을 되돌릴까"를 커밋 단위로 고를 수 없다.

## 언제 끊나 (트리거)

넷이다. 이 중 하나가 성립하면 그 자리에서 커밋한다.

| 트리거 | 무엇이 끝났을 때 |
|---|---|
| 항목 `done` | 요청 항목(`request.json` 의 `items`) 하나가 끝났다 |
| 킷 작업 종료 | 그래프 밖 작업(검사 추가·문서 규약·스킬 수정) 하나가 끝났다 |
| 사인오프 | `review.md` 에 `status: passed` 를 적었다 |
| 사이클 닫힘 | 사이클 리포트를 발행하고 `CYCLE.md` 의 줄을 옮겼다 |

트리거가 없으면 커밋하지 않는다. "턴이 끝났다"는 트리거가 아니다 — 턴은 작업의 단위가 아니라
대화의 단위라서, 그것으로 끊으면 커밋이 작업과 아무 관계가 없어진다.

## 조건 — 통과한 것만 커밋한다

- `node gates/run-gates.mjs` 가 통과한다.
- 이번에 손댄 부품의 계약 테스트가 통과한다(`@check-guards` 가 그 경로를 가리키는 검사).

실패한 상태는 커밋하지 않는다. 실패를 커밋하면 그 커밋으로 되돌아가는 것이 복구가 아니게 된다.

## 한 커밋 = 한 부류

부류는 넷이다.

| 부류 | 무엇 | 예 |
|---|---|---|
| 제품 코드 | `projects/<이름>/src/**`, 마이그레이션, 설정 | `feat(feed): …` |
| 스펙·문서 | `projects/<이름>/docs/**` | `docs(spec): …` |
| 과정 기록 | `projects/<이름>/workspace/**`, `report/**` | `chore(wrap-up): …` |
| 킷 | 루트의 `scripts/`·`docs/`·`.claude/`·`.agents/` | `feat(kit): …` |

- **같은 턴에 여러 부류를 고쳤으면 커밋도 그만큼 나눈다.** 섞으면 "제품을 되돌리려다 킷 수리까지
  되돌아가는" 일이 생기고, 그걸 피하려면 커밋 하나를 손으로 쪼개야 한다.
- **요청 밖 작업은 언제나 별도 커밋이다.** 요청 안의 것과 같은 부류여도 따로 끊는다. 요청 밖이라는
  사실이 커밋 목록에서 보여야, 나중에 "왜 이게 여기 들어왔나"를 물을 자리가 생긴다.

## 메시지

기존 관행 그대로다 — `type(scope): 무엇 — 왜` 한 줄. 본문에는 **항목 id 와 결정 id** 를 적는다.

```
feat(ingest): 수집 목적지 호스트를 소스 목록으로 제한 — 내부 주소를 받아 오는 길을 막는다

- 항목: ingest-auth INV-G1
- 결정: signal-20260920-1-d2 (사용자 답: 착수해)

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
Claude-Session: <이 세션 링크>
```

id 를 적는 이유는 커밋에서 "왜"로 거슬러 갈 수 있게 하려는 것이다. 커밋 메시지 한 줄에 이유를
다 적으려 하면 한 줄이 문단이 된다.

## 보호 파일은 커밋에 넣지 않는다

`gates/`·`graph.mjs`·`.claude/hooks/`·`.claude/settings.json`·`docs/LESSONS.md` 는 사용자가 직접
붙이는 파일이다. **붙이는 것이 사용자 몫이면 커밋도 사용자 몫이다** — 에이전트가 커밋해 버리면,
사용자가 아직 읽지 않은 변경이 이력에 사용자 이름으로 들어간다.

`git add` 에서 빼고, **미커밋으로 남아 있다는 것을 보고에 한 줄로 적는다.** 조용히 빼면
"왜 내 작업 트리가 안 깨끗하지"가 남는다.

**예외 하나 — 사용자가 이미 붙인 것은 커밋한다.** 위 규칙이 막으려는 것은 「사용자가 아직
읽지 않은 변경이 이력에 들어가는 것」이다. 사용자가 직접 붙였으면 그 전제가 깨진다.
판정은 말이 아니라 검사로 한다 — 그 패치의 확인 검사가 통과하면 붙은 것이고, 커밋 메시지에
그 결과를 적는다(예: `check-hash-newline 4/4`). 검사가 없는 보호 파일 변경은 이 예외를
쓰지 않는다.

## push 는 사이클이 닫힐 때

항목마다 올리지 않는다. 사이클 리포트를 발행하는 자리에서 한 번 올린다 — 그때가 "이 지시에 대해
한 덩어리가 끝났다"가 성립하는 유일한 지점이다.

**push 자체는 `auto-decide` 다.** 물어서 정하지 않는다.

### 배포 프로젝트는 배포 빌드가 테스트를 먼저 돌린다 (2026-12-04~)

main 에 push 하면 운영 배포되는 프로젝트는 **fankkuk(fankkuk.com)·signal(simoori.com)** 둘이다. 둘 다 `vercel.json` 의
`buildCommand` 가 그 프로젝트의 단위 테스트를 먼저 돌리고, 하나라도 실패하면 빌드가 멈춰 이전 배포가 그대로 남는다.
배포 빌드는 push 된 커밋 내용만 받으므로, 커밋에서 빠진 파일·다른 세션의 미커밋 파일과 무관하다.
signal 은 그 폴더가 안 바뀐 push 에서는 빌드 자체를 건너뛴다(Vercel 설정).

**테스트는 Vercel 환경 변수 없이 돈다** — `env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test npm test …`.
운영 빌드에는 `VERCEL_ENV=production` 과 운영 비밀값이 들어 있어서, 그대로 돌면 제품 코드가 가짜 창구 대신 실제 창구를
고르고 테스트가 운영 서비스에 요청을 보낸다(2026-12-04 운영 빌드에서 fankkuk 주소 저장 테스트가 운영 서명 창구에 두 번 닿았다 —
창구가 가짜 연결 도장을 거부해 발송은 없었다). 미리보기 빌드(`VERCEL_ENV=preview`)에서는 드러나지 않으므로, 배포 설정을
미리보기로만 확인하고 끝내지 않는다. `NODE_ENV=test` 도 빼면 안 된다 — 빌드 환경이 `NODE_ENV=production` 이라 React 가
`act` 를 내보내지 않아 화면 테스트가 전부 실패한다. 두 프로젝트의 `tests/setup/refuse-production-env.ts`(vitest `globalSetup`)가
`VERCEL_ENV=production` 이면 테스트를 하나도 시작하지 않고 실패시킨다 — `env -i` 가 빠지면 비밀값을 든 채 도는 대신 빌드가 멈춘다.

push 직전 전체 검사(`.git/hooks/pre-push` 가 `node gates/run-gates.mjs` 를 돌리던 것)는 이것으로 대신하고 같은 날 없앴다.
원문은 `docs/references/hook-archive/2026-12-04-pre-push-full-gates.sh`, 되살리는 절차(그날 같이 바꾼 턴 끝 검사 되돌리기 포함)는
`docs/references/hook-archive/README.md`. `git push --no-verify` 로 건너뛰는 것은 여전히 사용자가 시킬 때만이다.

**2026-12-07 부터 pre-push 는 두 검사를 돈다** — 사인오프 대조(`scripts/check-push-signoff.mjs`)와 약관 브랜치 검사.
main 으로 push 되는 범위에서 `src` 가 바뀐 배포 프로젝트(vercel.json 이 있는 프로젝트)마다, 그 커밋의 코드로 사인오프 해시를 다시 떠서
`workspace/review.md` 의 `status: passed`·`basis` 와 맞는지 본다. 안 맞으면 push 를 거부한다 — main push 가 곧 운영 배포라서다.
다른 프로젝트만 바뀐 push 와 main 이 아닌 브랜치 push 는 보지 않는다. 실측 0.1~1.3초.
훅은 레포에 저장되지 않으므로 지워졌으면 `node scripts/check-push-signoff.mjs --install` 로 다시 넣는다(두 검사가 같은 입력을 받게 맨 앞에서 입력을 받아 둔다).

**push 한 뒤의 규칙:**

1. 배포 프로젝트나 공용 파일 변경이 들어간 push 를 한 세션은 그 push 의 배포 결과를 확인한다.
   `gh api "repos/{owner}/{repo}/deployments?sha=<커밋>"` 과 그 `statuses`, 또는
   `npx vercel ls <Vercel 프로젝트> -m githubCommitSha=<커밋>` 로 성공·실패를 읽는다
   (Vercel 프로젝트: fankkuk = `webdev-colab-kit-adaptive-xqne`, signal = `webdev-colab-kit-adaptive`).
2. 실패 원인이 자기 작업의 커밋이면 그 세션이 고친다.
3. 실패 원인이 다른 세션·도구의 커밋이면 고치지 않고, 원인 커밋과 실패한 테스트를 사용자에게 알린다.
4. 자기 push 이전부터 실패 상태였으면 알리기만 한다.
5. 테스트의 가짜 실패(시간 초과 등)로 급한 배포가 막혔을 때는 사용자 지시로 `buildCommand` 커밋을 되돌린다.

배포 기계는 이 PC 보다 약 4배 느리다(fankkuk 테스트 로컬 63초 · 배포 256~335초, 빌드 전체 약 6~7분). 빌드 로그에 테스트마다 걸린 시간이
남으므로(`--reporter=verbose --slowTestThreshold=0`), 기본 제한 5초에 가까워지는 테스트는 그 로그에서 찾는다.

**`escalate` 인 것은 이미 올라간 것을 바꾸는 일이다** — push 된 커밋의 amend, 이력 재작성,
force push. 남이 이미 받아 갔을 수 있는 것을 바꾸는 일이라 되돌릴 수 없다. 카드로 올린다.

## 선행 조건 — 줄바꿈 정규화 (2026-09-20 해결됨)

`gates/graph-stop.mjs` 의 산출물 해시가 파일을 바이트 그대로 뜬다. 이 레포는 `core.autocrlf=true`
라 커밋과 체크아웃이 줄바꿈을 바꾸고, 그러면 **내용이 한 글자도 안 바뀌었는데 해시가 달라져**
사인오프가 낡는다. 커밋을 항목마다 끊기 시작하면 이 경로를 매 커밋 밟는다.

→ `docs/references/pending-patches/2026-09-20-hash-newline.md` 로 고쳤고 **2026-09-20 에 붙었다.**
확인: `node scripts/check-hash-newline.mjs` → 4/4 통과.
