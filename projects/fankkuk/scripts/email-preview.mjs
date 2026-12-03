// 메일 공통 양식 미리보기 — node scripts/email-preview.mjs
// 대표 시안 셋(가입 환영 · 승인 요청 · 추가 결제 요청)을 공통 양식(src/shared/api/mail/layout.ts)으로 그려
// docs/design/mockups/email-layout-20261203/ 에 HTML 로 쓴다. 메일을 보내지 않는다.
// 문장은 지금 운영 코드의 문장(signup-mail · notification-body)을 그대로 옮기고, 새로 쓴 것은 제목·미리보기 한 줄뿐이다.
// 브라우저에서 바로 열리게 그림 주소만 같은 폴더의 img/ 로 바꾼다(실제 메일은 https://fankkuk.com/images/email/…).

import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import { drafts } from "./email-drafts.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { renderMailHtml, renderMailText } = await jiti.import("../src/shared/api/mail/layout.ts");

const ORIGIN = "https://fankkuk.com";
const OUT = root + "docs/design/mockups/email-layout-20261203/";
mkdirSync(OUT + "img", { recursive: true });
copyFileSync(root + "public/images/email/logo-80.png", OUT + "img/logo-80.png");
copyFileSync(root + "public/images/email/cat-192.png", OUT + "img/cat-192.png");

const local = (html) => html.replaceAll(`${ORIGIN}/images/email/`, "img/");
const blocked = (html) => html.replace(/src="img\/[^"]+"/g, 'src="img/blocked.png"');

const pages = [];
for (const [variant, nick] of [["", "하루"], ["-long", "별빛가득한밤하늘을좋아하는하루하루팬클럽"]]) {
  for (const [key, d] of Object.entries(drafts(nick))) {
    const html = local(renderMailHtml(d.content, { assetOrigin: ORIGIN }));
    writeFileSync(`${OUT}${key}${variant}.html`, html);
    if (!variant) {
      writeFileSync(`${OUT}${key}-noimg.html`, blocked(html));
      writeFileSync(`${OUT}${key}.txt`, `제목: ${d.subject}\n미리보기: ${d.content.preheader}\n\n${renderMailText(d.content)}\n`);
      pages.push({ key, ...d });
    }
  }
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const index = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>메일 공통 양식 시안</title>
<style>body{margin:0;padding:24px;background:#e5e7eb;font-family:system-ui,'Malgun Gothic',sans-serif;color:#1F2937}
h1{font-size:20px}h2{font-size:16px;margin:32px 0 8px}.row{display:flex;gap:24px;align-items:flex-start;flex-wrap:wrap}
.box{background:#fff;border:1px solid #cbd5e1}.cap{font-size:13px;color:#55606E;margin:4px 0}
iframe{border:0;display:block;background:#F7F9FB}.inbox{font-size:14px;background:#fff;border:1px solid #cbd5e1;padding:8px 12px;max-width:680px;margin-bottom:8px}
.inbox b{margin-right:8px}.inbox span{color:#55606E}</style></head><body>
<h1>메일 공통 양식 시안 — 대표 셋</h1>
<p class="cap">각 메일: 받은편지함 한 줄 · PC 680 · 휴대폰 375 · 긴 닉네임(휴대폰) · 그림 막힘(PC). 문구 원문은 같은 폴더의 *.txt</p>
${pages
  .map(
    (p) => `<h2>${esc(p.title)}</h2>
<div class="inbox"><b>${esc(p.subject)}</b><span>${esc(p.content.preheader)}</span></div>
<div class="row">
<div><p class="cap">PC</p><div class="box"><iframe src="${p.key}.html" width="680" height="760"></iframe></div></div>
<div><p class="cap">휴대폰 375</p><div class="box"><iframe src="${p.key}.html" width="375" height="760"></iframe></div></div>
<div><p class="cap">긴 닉네임 · 휴대폰</p><div class="box"><iframe src="${p.key}-long.html" width="375" height="760"></iframe></div></div>
<div><p class="cap">그림 막힘 · PC</p><div class="box"><iframe src="${p.key}-noimg.html" width="680" height="760"></iframe></div></div>
</div>`,
  )
  .join("\n")}
</body></html>`;
writeFileSync(OUT + "index.html", index);
console.log(`썼다: ${OUT}index.html (메일 ${pages.length}개 × 기본·긴 닉네임·그림 막힘)`);
