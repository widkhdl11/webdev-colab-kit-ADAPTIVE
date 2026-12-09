#!/usr/bin/env bash
# manual/0046_approval_sign_gift_approved.sql 을 로컬 Supabase DB 에 적용한다 — 사람이 직접 실행한다(에이전트는 실행하지 않는다).
# 하는 일: 승인하면 보낸 팬에게 「선물 승인」 알림 줄 하나(notifications INV-N24, 2026-12-09). 0028·마이그레이션 20261210000100 뒤에.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
docker exec -i supabase_db_fankkuk psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$here/0046_approval_sign_gift_approved.sql"
echo "manual/0046 적용됨 — 확인: npx vitest run --config vitest.integration.config.mts alert-channel-cleanup notifications-db"
