import type { SupabaseClient } from "@supabase/supabase-js";

// 이용 정지 확인 (member-suspension INV-MS2·MS8) — 서버 전용 키로만 부른다.

/**
 * 그 로그인 주소의 계정이 정지돼 있고 비밀번호가 맞으면 대표가 적은 사유, 아니면 null.
 * 인증 서버는 막힌 계정이면 비밀번호를 보기 전에 거부하므로 비밀번호 확인은 DB 함수가 같은 해시로 한다.
 */
export type SuspendedLoginReason = (email: string, password: string) => Promise<string | null>;

export function suspendedLoginReasonOf(admin: Pick<SupabaseClient, "rpc">): SuspendedLoginReason {
  return async (email, password) => {
    const { data, error } = await admin.rpc("suspended_login_notice", { p_email: email, p_password: password });
    if (error || !Array.isArray(data)) return null;
    const row: unknown = data[0];
    if (typeof row !== "object" || row === null) return null;
    const reason = (row as { reason?: unknown }).reason;
    return typeof reason === "string" ? reason : null;
  };
}

/** PostgREST: 부른 DB 함수가 없다 */
const FUNCTION_MISSING = "PGRST202";

/** 그 계정이 지금 이용 정지인가(알림 링크 로그인) */
export type AccountSuspended = (accountId: string) => Promise<boolean>;

export function accountSuspendedOf(admin: Pick<SupabaseClient, "rpc">): AccountSuspended {
  return async (accountId) => {
    const { data, error } = await admin.rpc("account_suspended", { p_account: accountId });
    // 함수가 없는 DB(정지 마이그레이션 적용 전)에는 정지된 계정도 있을 수 없다 — 그 경우만 「정지 아님」.
    // 코드가 DB 보다 먼저 배포돼도 알림 링크 로그인이 전부 막히지 않게(2026-12-03). 다른 오류는 그대로 실패.
    if (error?.code === FUNCTION_MISSING) return false;
    if (error) throw new Error(`이용 정지 여부를 읽지 못했다: ${error.code}`);
    return data === true;
  };
}
