# 2026-12-04 훅 작업 되돌리기

그날 훅을 두 가지 바꿨다. 문제가 생기면 둘 중 문제 된 것만 되돌린다. 둘은 서로 기대지 않아서 하나만 되돌려도, 둘 다 되돌려도 안전하다
(아래 「부분 조합」).

| 바꾼 것 | 커밋 | 되돌리면 |
|---|---|---|
| ① 턴 끝 검사가 파일이 바뀐 프로젝트만 타입 검사·테스트를 다시 돈다 | `22aedb4d` (보호 파일 `gates/graph-stop.mjs`·`gates/run-gates.mjs`) | 턴마다 모든 프로젝트를 다시 돈다 — 고치기 전 증상(턴 끝 훅이 몇 분씩 도는 것)이 돌아온다 |
| ② push 직전 전체 검사를 없앴다 | 레포 밖 `.git/hooks/pre-push` (원문 보관: 이 폴더의 `2026-12-04-pre-push-full-gates.sh`) | push 할 때마다 전체 게이트가 몇 분 돈다. 다른 세션의 커밋 안 된 파일 때문에 push 가 막힐 수 있다 |

## ① 턴 끝 검사 되돌리기 — 사용자가 직접 (보호 파일)

1. 그 두 파일이 그날 이후 그대로인지 본다. 다르면 아래 2를 하지 말고 멈춘다(그 뒤 고친 내용까지 지워진다).

   ```sh
   git diff --quiet 22aedb4d HEAD -- gates/graph-stop.mjs gates/run-gates.mjs && echo "그대로 — 되돌려도 된다"
   ```

2. 두 파일만 그 전 판으로 돌리고 커밋한다. 같은 커밋의 문서 두 개(commit-policy·pending-patches)는 그 뒤 내용이 바뀌어
   `git revert 22aedb4d` 는 충돌한다 — 두 파일만 되돌린다.

   ```sh
   git checkout 22aedb4d^ -- gates/graph-stop.mjs gates/run-gates.mjs
   git commit -m "revert(gates): 턴 끝 검사를 모든 프로젝트로 되돌림 (22aedb4d 의 gates 두 파일)"
   ```

3. 되돌아갔는지 확인한다(3~5분). **되돌린 뒤에는 이 검사가 실패해야 맞다.**

   ```sh
   node scripts/check-graph-stop-project-reuse.mjs
   ```

   - 되돌린 판: 「실패 6건」 — G2·R1·R2·R3·D1·C2-속도가 실패하고 「프로젝트별 재사용이 없어 G3~G13 은 건너뛴다」가 나온다.
     C2-안전·C3-안전(고친 프로젝트·실패한 프로젝트는 반드시 다시 돈다)은 통과한다.
   - 지금 판(되돌리기 전): 23/23 통과.
   - 2026-12-04 에 보호 파일을 건드리지 않고 그 전 판을 작업용 폴더에 꺼내 `--graph-stop`·`--run-gates` 로 돌려 위 결과를 확인했다.

4. `.git/graph-stop-project-cache.json` 은 옛 훅이 읽지 않으므로 둬도 된다. 지우고 싶으면 그 파일만 지운다.

## ② push 직전 전체 검사 되살리기

보관본 첫 줄이 `#!/bin/sh` 라서 그대로 복사하면 된다. 명령 두 줄(약관 검사·전체 검사)은 없앤 날의 훅과 같다.

```sh
cp docs/references/hook-archive/2026-12-04-pre-push-full-gates.sh .git/hooks/pre-push
grep -c "run-gates" .git/hooks/pre-push   # 1 이 나오면 되살아난 것(지금은 0)
```

- 2026-12-04 임시 저장소에서 확인: 지금 훅(약관 검사만)은 push 가 나가고, 보관본을 복사한 훅은 `[pre-push-gates]` 를 찍고
  전체 검사를 불러 push 를 멈췄다(그 저장소에 게이트가 없어 실패 — 검사를 부른다는 것만 본 것이다).
- 되살린 뒤에는 `git push --no-verify` 로 건너뛰는 것이 다시 「사용자가 시킬 때만」이 된다. `docs/references/commit-policy.md`
  「배포 프로젝트는 배포 빌드가 테스트를 먼저 돌린다」 문단의 「pre-push 에는 약관 브랜치 검사만 남아 있으므로」 문장을 같이 고친다.
- 배포 빌드의 테스트(`vercel.json` 의 `buildCommand`)는 그대로 둬도 된다 — 둘이 같이 있으면 같은 테스트를 push 때와 배포 때 두 번 돌 뿐이다.

## 부분 조합

| 상태 | 결과 |
|---|---|
| ①만 되돌림 | 턴 끝에 모든 프로젝트를 돈다. push 직전 검사는 없다. 안전하다(느려질 뿐) |
| ②만 되돌림 | 턴 끝은 바뀐 프로젝트만, push 직전에 전체가 돈다 — 12-04 낮에 실제로 쓰던 조합이다 |
| 둘 다 되돌림 | 12-04 이전과 같다 |

## 배포 빌드의 테스트는 훅이 아니다

배포를 막는 테스트는 `projects/fankkuk/vercel.json`·`projects/signal/vercel.json` 의 `buildCommand` 다. 이것을 되돌리는 기준은
`docs/references/commit-policy.md` 「push 한 뒤의 규칙」 5번(사용자 지시로만)이다. 되돌릴 때 `env -i` 만 빼고 테스트를 남기면
두 프로젝트의 `tests/setup/refuse-production-env.ts` 가 운영 빌드를 멈춘다 — 테스트를 남길 거면 `env -i` 도 남긴다.
