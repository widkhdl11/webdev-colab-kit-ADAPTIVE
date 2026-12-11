#!/usr/bin/env bash
# manual/0047_notification_prefs_migrate.sql 을 로컬 Supabase DB 에 적용한다 — 사람이 직접 실행한다(에이전트는 실행하지 않는다).
# 하는 일: 옛 알림 설정(카카오톡·이메일 켬)을 새 묶음별 받는 방법으로 옮기고, 연락처 함수에서 옛 칸 확인을 뺀다(notification-preferences INV-NP2·NP3).
# 먼저: 마이그레이션 20261211000200_notification_preferences 가 적용돼 있어야 한다(없으면 아무것도 바꾸지 않고 멈춘다).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
docker exec -i supabase_db_fankkuk psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$here/0047_notification_prefs_migrate.sql"
echo "manual/0047 적용됨 — 확인: npx vitest run --config vitest.integration.config.mts notification-preferences"
