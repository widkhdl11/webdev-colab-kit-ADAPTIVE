import { after, type NextRequest } from "next/server";
import { readViewer } from "@/entities/session/model/viewer";
import { notifyInquiryReceived } from "@/features/inquiry-submit/lib/inquiry-received-mail";
import { submitInquiry } from "@/features/inquiry-submit/model/submit-inquiry";
import { readMailConfig } from "@/shared/api/mail/config";
import { createMailSender } from "@/shared/api/mail/send";
import { createRequestSupabase } from "@/shared/api/supabase/server";
import { handlePrivateJsonPost } from "@/shared/lib/http/private-json";

// 1:1 문의 남기기 (admin-console INV-K11, 결정 d25). 같은 사이트의 JSON 요청만, 응답은 저장하지 않는다(no-store).
// 로그인한 사람의 세션 클라이언트로 DB 를 부른다 — 쓴 사람은 DB 가 그 토큰의 사람으로 기록한다. 관리자 키를 쓰지 않는다.
// INV-K20: 등록이 성공하면 응답 뒤에(after) 운영자에게 메일 한 통 — 닉네임과 관리자 화면 주소만. 메일 서비스가 느려도 응답이 늦어지지 않는다.
export async function POST(req: NextRequest) {
  return handlePrivateJsonPost(req, async (body) => {
    const session = await createRequestSupabase();
    return submitInquiry(session, body, {
      onCreated: (inquiryId) =>
        after(async () => {
          // 닉네임은 메일에만 쓴다 — 응답 뒤에 읽어 등록 응답을 늦추지 않는다
          const viewer = await readViewer(session).catch(() => null);
          await notifyInquiryReceived(
            {
              getMailer: () => {
                const mail = readMailConfig(process.env);
                return { send: createMailSender(mail), appOrigin: mail.appOrigin };
              },
            },
            { nickname: viewer?.nickname ?? "", inquiryId },
          );
        }),
    });
  });
}
