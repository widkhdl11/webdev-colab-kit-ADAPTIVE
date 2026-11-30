#!/usr/bin/env bash
# manual/0041_signature_link_attestation.sql 을 로컬 Supabase DB 에 적용한다 — 사람이 직접 실행한다(에이전트는 실행하지 않는다).
# 하는 일: 승인 서명 연결 도장 — 연결 기록에 도장 칸, 도장 있는 연결만 연결로 보는 판정 함수, 연결을 적는 두 길이 도장을 받음(approval-signature INV-S16).
# manual/0027·0028·0037·0040 이 적용돼 있어야 한다(파일 첫 검사가 본다). 한 트랜잭션이라 실패하면 아무것도 남지 않는다.
# 운영 DB 는 Supabase SQL 편집기에 파일 내용을 그대로 붙여 넣어 적용한다 — 앱 배포보다 먼저(docs/deploy-runbook.md).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
docker exec -i supabase_db_fankkuk psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$here/0041_signature_link_attestation.sql"
echo "manual/0041 적용됨 — 확인: npx vitest run --config vitest.integration.config.mts signature-link-attestation-db approval-attestation-db signature-link-db signup-kakao-sign-db"
