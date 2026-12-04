# 2026-12-04 에 없앤 push 직전 전체 검사 — .git/hooks/pre-push 의 원문(그대로)
# 없앤 이유: 작업 폴더를 검사해 커밋에서 빠진 파일을 놓치고, 다른 세션의 미커밋 파일 때문에 push 를 잘못 막았다.
# 대신 배포 빌드(fankkuk·signal 의 vercel.json buildCommand)가 그 프로젝트 테스트를 먼저 돌린다.
# 되돌리려면: 아래 '#!/bin/sh' 부터 끝까지를 .git/hooks/pre-push 로 쓴다(셋째 줄이 전체 검사, 둘째 줄은 약관 검사라 지금도 있다).

#!/bin/sh
G="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/scripts/guard-terms-branch.mjs"; if [ -f "$G" ]; then node "$G" --pre-push || exit 1; else echo "[guard-terms-branch] 검사 스크립트 없음 — 건너뜀: $G" >&2; fi
echo "[pre-push-gates] push 전 전체 게이트(타입 검사·테스트 포함)를 돌린다 — 몇 분 걸린다. 급할 때만: git push --no-verify" >&2; (cd "$(git rev-parse --show-toplevel)" && node gates/run-gates.mjs) || { echo "[pre-push-gates] 게이트 실패 — push 를 멈췄다. 위 실패를 고친 뒤 다시 push 한다." >&2; exit 1; }
