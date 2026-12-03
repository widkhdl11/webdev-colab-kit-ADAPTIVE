// 메일 공통 양식 미리보기 — node scripts/email-preview.mjs
// 대표 시안 셋(가입 환영 · 승인 요청 · 추가 결제 요청)을 공통 양식(src/shared/api/mail/layout.ts)으로 그려
// docs/design/mockups/email-layout-20261203/ 에 HTML 로 쓴다. 메일을 보내지 않는다.
// 문장은 지금 운영 코드의 문장(signup-mail · notification-body)을 그대로 옮기고, 새로 쓴 것은 제목·미리보기 한 줄뿐이다.
// 브라우저에서 바로 열리게 그림 주소만 같은 폴더의 img/ 로 바꾼다(실제 메일은 https://fankkuk.com/images/email/…).

import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = fileURLToPath(new URL("..", import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { renderMailHtml, renderMailText } = await jiti.import("../src/shared/api/mail/layout.ts");
const { mailFooterLines } = await jiti.import("../src/shared/config/mail-footer.ts");
const { APPROVAL_DEADLINE_DAYS } = await jiti.import("../src/entities/order/config/approval-deadline.ts");

const ORIGIN = "https://fankkuk.com";
const OUT = root + "docs/design/mockups/email-layout-20261203/";
mkdirSync(OUT + "img", { recursive: true });
copyFileSync(root + "public/images/email/logo-80.png", OUT + "img/logo-80.png");
copyFileSync(root + "public/images/email/cat-192.png", OUT + "img/cat-192.png");

const NO_DETAIL = ["선물의 자세한 내용은 메일에 포함하지 않습니다.", "로그인 후 위 링크에서 확인해 주세요."];

function drafts(nick) {
  const hello = `안녕하세요, ${nick}님.`;
  return {
    welcome: {
      title: "가입 환영 — 팬",
      subject: "[팬꾹] 가입 완료 안내",
      content: {
        preheader: "선물 소식은 카카오톡과 이메일로 안내해 드립니다.",
        greeting: hello,
        heading: "팬꾹에 오신 것을 환영해요",
        body: ["팬꾹에 가입해 주셔서 감사합니다.", "선물 소식은 카카오톡과 이메일로 안내해 드립니다."],
        action: { text: "팬꾹 바로가기", href: ORIGIN },
        notes: ["본인이 가입하지 않았다면 이 메일에 회신해 주세요."],
        illustration: { path: "/images/email/cat-192.png", alt: "팬꾹 고양이", width: 80, height: 80 },
        footer: mailFooterLines(ORIGIN, "fan"),
      },
    },
    approval: {
      title: "승인 요청 — 크리에이터",
      subject: "[팬꾹] 선물 승인 요청 안내",
      content: {
        preheader: `승인 대기 총 3건 · ${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않으면 자동으로 반려됩니다.`,
        greeting: hello,
        heading: "승인을 기다리는 선물이 있습니다",
        body: ["별빛님 외 2명이 선물을 보내기 위해 승인을 요청했습니다.", "선물 내용을 확인한 뒤 승인하거나 거절해 주세요."],
        facts: [
          { label: "승인 대기", value: "총 3건" },
          { label: "자동 반려", value: `${APPROVAL_DEADLINE_DAYS}일 안에 승인하지 않은 요청은 자동으로 반려됩니다.` },
        ],
        action: { text: "승인 화면 열기", href: `${ORIGIN}/creator/actions` },
        notes: NO_DETAIL,
        footer: mailFooterLines(ORIGIN, "creator"),
      },
    },
    difference: {
      title: "추가 결제 요청 — 팬",
      subject: "[팬꾹] 상자 크기에 따른 추가 결제 안내",
      content: {
        preheader: "추가 결제를 완료하면 크리에이터에게 발송합니다.",
        greeting: hello,
        heading: "추가 결제를 진행해 주세요",
        body: ["보내신 상자가 신청한 크기보다 커서 추가 결제가 필요합니다.", "추가 결제를 완료하면 크리에이터에게 발송합니다."],
        facts: [
          { label: "주문번호", value: "FC-7K3M9" },
          { label: "결제 기한", value: "7일 안에 결제하지 않으면 보내신 주소로 반송됩니다." },
        ],
        action: { text: "추가 결제하기", href: `${ORIGIN}/gifts/FC-7K3M9` },
        notes: NO_DETAIL,
        footer: mailFooterLines(ORIGIN, "fan"),
      },
    },
  };
}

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
