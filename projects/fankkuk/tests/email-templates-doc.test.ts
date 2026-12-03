import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EMAIL_TEMPLATES_DOC_PATH, renderEmailTemplatesDoc } from "./email-templates-doc";

// 이메일 문구 모음 문서가 실제로 나가는 메일과 같은지 본다. 메일 문구(코드)를 고치고 문서를 다시 뽑지 않았거나,
// 문서만 손으로 고쳤으면 실패한다 — 고치는 법: npm run copy:emails (문서를 코드로 다시 뽑는다).

describe("이메일 문구 모음 문서", () => {
  it("문서가 지금 코드가 보내는 제목·본문과 같다", () => {
    const doc = readFileSync(join(process.cwd(), EMAIL_TEMPLATES_DOC_PATH), "utf8").replace(/\r\n/g, "\n");
    expect(doc, "메일 문구와 문서가 다르다 — npm run copy:emails 로 문서를 다시 뽑는다").toBe(renderEmailTemplatesDoc());
  });

  it("문서에는 계정 메일 셋과 보낼 수 있는 알림 종류가 빠짐없이 있다", () => {
    const doc = renderEmailTemplatesDoc();
    expect(doc).toContain("### 가입 환영 메일 — 팬\n");
    expect(doc).toContain("### 이메일 변경 안내 — 예전 주소로\n");
    for (const kind of ["approval_request", "arrived", "status_digest", "return_address_reminder"]) expect(doc).toContain(`\`${kind}\``);
    expect(doc).not.toContain("`in_transit`\n");
  });
});
