// 이메일 문구 모음(docs/copy/email-templates.md)을 앱 코드로 다시 뽑는다 — npm run copy:emails.
// 메일 문구(signup-mail · email-changed-mail · notification-body · shared/config/mail-footer)를 고친 뒤 돌린다. 문서가 코드와 다르면 시험(tests/email-templates-doc.test.ts)이 실패한다.
// 만드는 일은 tests/email-templates-doc.ts 하나가 한다 — 시험과 같은 함수라 두 쪽이 다른 문서를 만들 일이 없다.
// 앱 코드는 `@/…` 경로를 써서 node 만으로는 못 불러오므로 jiti 로 그 경로를 src 로 풀어 불러온다.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = fileURLToPath(new URL("..", import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { EMAIL_TEMPLATES_DOC_PATH, renderEmailTemplatesDoc } = await jiti.import("../tests/email-templates-doc.ts");

const doc = renderEmailTemplatesDoc();
writeFileSync(root + EMAIL_TEMPLATES_DOC_PATH, doc, "utf8");
console.log(`${EMAIL_TEMPLATES_DOC_PATH} — 메일 ${(doc.match(/^### /gm) ?? []).length}개`);
