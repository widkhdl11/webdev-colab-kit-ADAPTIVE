import { z } from "zod";
import { nicknameSchema } from "@/entities/session/model/nickname-rule";
import { EMAIL_SHAPE } from "@/shared/lib/validation/email-shape";

// INV-A5 입력 경계 — 앱 서버가 먼저 검사한다. DB 함수 update_my_account 가 같은 규칙으로 다시 검사한다.
// 본문에서 닉네임·이메일 두 칸만 꺼낸다(알림 칸이 와도 읽지 않는다 — 알림은 /api/me/notifications, notification-preferences INV-NP1). 사람 ID·아이디·역할·휴대폰 번호 칸은 있어도 읽지 않는다(INV-A3·A4).
// 글자 수는 DB 의 char_length 와 같게 코드 포인트로 센다(이모지 하나 = 한 글자).
// 닉네임 규칙은 가입과 같다(signup INV-U13 — nickname-rule). 금칙어·연락처 필터와 겹침은 DB 가 본다.

const chars = (s: string) => [...s].length;

export const accountInputSchema = z.object({
  nickname: nicknameSchema,
  email: z
    .string()
    .trim()
    .refine((s) => chars(s) <= 254 && EMAIL_SHAPE.test(s), "이메일 주소를 확인해 주세요."),
});

export type AccountInput = z.infer<typeof accountInputSchema>;
