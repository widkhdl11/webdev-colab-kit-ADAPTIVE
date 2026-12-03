#!/usr/bin/env bash
# manual/0044_email_no_confirm.sql 을 로컬 Supabase DB 에 적용한다 — 사람이 직접 실행한다(에이전트는 실행하지 않는다).
# 하는 일: 이메일 확인 절차를 없앤다(확인 대기 → 바로 사용 중, 지금 확인 대기 주소도 옮김) · 이메일을 끈 사람에게는 꼭 가는 알림도 메일로 보내지 않는다.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
docker exec -i supabase_db_fankkuk psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$here/0044_email_no_confirm.sql"
echo "manual/0044 적용됨 — 확인: npx vitest run --config vitest.integration.config.mts my-account-mail"
