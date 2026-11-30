#!/usr/bin/env bash
# manual/0043_sign_request_limit_20.sql 을 로컬 Supabase DB 에 적용한다 — 사람이 직접 실행한다(에이전트는 실행하지 않는다).
# 하는 일: 카카오톡 서명 요청 한도(가입 3단계·설정 연결·주소 등록)의 1시간·하루 10번 → 20번. manual/0042 가 적용돼 있어야 한다.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
docker exec -i supabase_db_fankkuk psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$here/0043_sign_request_limit_20.sql"
echo "manual/0043 적용됨 — 확인: npx vitest run --config vitest.integration.config.mts signup-kakao-sign-db signature-link-db creator-address-sign-db"
