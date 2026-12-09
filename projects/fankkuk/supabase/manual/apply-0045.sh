#!/usr/bin/env bash
# manual/0045_must_deliver_email_without_template.sql 을 로컬 Supabase DB 에 적용한다 — 사람이 직접 실행한다(에이전트는 실행하지 않는다).
# 하는 일: 알림톡 템플릿이 없는 꼭 가는 알림은 이메일을 끈 사람에게도 메일로 보낸다(notifications INV-N6, 2026-12-09).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
docker exec -i supabase_db_fankkuk psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$here/0045_must_deliver_email_without_template.sql"
echo "manual/0045 적용됨 — 확인: npx vitest run --config vitest.integration.config.mts alert-channel-cleanup"
