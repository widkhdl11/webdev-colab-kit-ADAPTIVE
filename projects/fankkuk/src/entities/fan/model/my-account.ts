import { z } from "zod";

// 내 정보 화면이 받는 모양. DB 함수 my_account 의 한 줄을 그대로 옮긴다.
// 알림 받는 방법은 2026-12-11 부터 알림 수신 설정(entities/notification — my_notification_settings)이 정본이다.
// my_account 의 옛 두 칸(notify_kakao·notify_email)과 「바로 받기」는 더 읽지 않는다(notification-preferences INV-NP3 「옛 칸은 지우지 않고 더 읽지 않는다」).
// 휴대폰은 DB 가 가린 모양만 온다(INV-A2) — 전체 번호를 담을 칸이 없다.

export type MyAccount = {
  loginId: string;
  nickname: string;
  /** 확인된 이메일. 알림 메일은 이 주소로만 간다(INV-A7). */
  email: string | null;
  /** 확인 메일을 보냈지만 아직 링크를 누르지 않은 주소. */
  pendingEmail: string | null;
  /** `010-****-5678` 꼴. 번호가 없으면 null. */
  phoneMasked: string | null;
};

const rowSchema = z.object({
  login_id: z.string(),
  nickname: z.string(),
  email: z.string().nullable(),
  pending_email: z.string().nullable(),
  phone_masked: z.string().regex(/^01\d-\*{4}-\d{4}$/).nullable(),
});

/** DB 한 줄을 화면 모양으로. 꼴이 틀리면 null — 특히 가리지 않은 번호가 오면 화면에 넘기지 않는다. */
export function toMyAccount(row: unknown): MyAccount | null {
  const parsed = rowSchema.safeParse(row);
  if (!parsed.success) return null;
  const r = parsed.data;
  return {
    loginId: r.login_id,
    nickname: r.nickname,
    email: r.email,
    pendingEmail: r.pending_email,
    phoneMasked: r.phone_masked,
  };
}
