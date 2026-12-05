// 메일 미리보기 — node scripts/email-preview.mjs
// 지금 코드가 보내는 메일 전부(tests/email-templates-doc.ts 의 emailSamples — 문서 docs/copy/email-templates.md 와 같은 목록)를
// docs/design/mockups/email-all-20261205/ 에 HTML 로 쓴다. 메일을 보내지 않는다.
// 회원 메일은 공통 양식(src/shared/api/mail/layout.ts), 운영자 메일 둘은 짧은 사실 문장(compose.ts) 그대로다.
// 브라우저에서 바로 열리게 그림 주소만 같은 폴더의 img/ 로 바꾼다(실제 메일은 https://fankkuk.com/images/email/…).
// 2026-12-03 대표 셋 시안(email-layout-20261203/)은 승인 기록으로 그대로 둔다.

import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = fileURLToPath(new URL("..", import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { emailSamples } = await jiti.import("../tests/email-templates-doc.ts");

const ORIGIN = "https://fankkuk.com";
const OUT = root + "docs/design/mockups/email-all-20261205/";
mkdirSync(OUT + "img", { recursive: true });
copyFileSync(root + "public/images/email/logo-80.png", OUT + "img/logo-80.png");
copyFileSync(root + "public/images/email/cat-192.png", OUT + "img/cat-192.png");

const local = (html) => html.replaceAll(`${ORIGIN}/images/email/`, "img/");
const blocked = (html) => html.replace(/src="img\/[^"]+"/g, 'src="img/blocked.png"');
/** 받은편지함에서 제목 다음에 보이는 한 줄 — 공통 양식의 숨긴 첫 칸. 운영자 메일에는 없다 */
const preheaderOf = (html) => html.match(/<div style="display:none[^>]*>([^&<]*)/)?.[1] ?? "";

const samples = emailSamples({ appOrigin: ORIGIN });
for (const m of samples) writeFileSync(`${OUT}${m.key}.html`, local(m.html));

// 긴 닉네임(휴대폰 폭에서 줄바꿈)과 그림이 막힌 메일 앱 — 대표 둘만
const LONG = "별빛가득한밤하늘을좋아하는하루하루팬클럽";
const longSamples = emailSamples({ nickname: LONG, appOrigin: ORIGIN });
const extra = [
  { key: "approval_request-long", of: "approval_request", cap: "긴 닉네임 · 휴대폰 375", width: 375, html: local(longSamples.find((m) => m.key === "approval_request").html) },
  { key: "welcome-noimg", of: "welcome", cap: "그림 막힘 · PC 680", width: 680, html: blocked(local(samples.find((m) => m.key === "welcome").html)) },
];
for (const e of extra) writeFileSync(`${OUT}${e.key}.html`, e.html);

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const GROUPS = { account: "계정 메일", operator: "운영자 메일", notification: "알림 메일" };
const frame = (key, width, cap) => `<div><p class="cap">${cap}</p><div class="box"><iframe src="${key}.html" width="${width}" height="760" title="${esc(key)} ${cap}"></iframe></div></div>`;
const section = (m) => `<h3 id="${m.key}">${esc(m.title)}</h3>
<div class="inbox"><b>${esc(m.subject)}</b><span>${esc(preheaderOf(m.html))}</span></div>
<div class="row">
${frame(m.key, 680, "PC 680")}
${frame(m.key, 375, "휴대폰 375")}
${extra
  .filter((e) => e.of === m.key)
  .map((e) => frame(e.key, e.width, e.cap))
  .join("\n")}
</div>`;
const index = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>메일 미리보기 — 지금 코드가 보내는 메일 전부</title>
<style>body{margin:0;padding:24px;background:#e5e7eb;font-family:system-ui,'Malgun Gothic',sans-serif;color:#1F2937}
h1{font-size:20px}h2{font-size:18px;margin:48px 0 0}h3{font-size:16px;margin:32px 0 8px}.row{display:flex;gap:24px;align-items:flex-start;flex-wrap:wrap}
.box{background:#fff;border:1px solid #cbd5e1}.cap{font-size:13px;color:#55606E;margin:4px 0}nav a{margin-right:12px;font-size:14px;color:#1F2937}
iframe{border:0;display:block;background:#F7F9FB}.inbox{font-size:14px;background:#fff;border:1px solid #cbd5e1;padding:8px 12px;max-width:680px;margin-bottom:8px}
.inbox b{margin-right:8px}.inbox span{color:#55606E}</style></head><body>
<h1>메일 미리보기 — 지금 코드가 보내는 메일 전부 (${samples.length}통)</h1>
<p class="cap">각 메일: 받은편지함 한 줄(제목 · 미리보기) · PC 680 · 휴대폰 375. 문구 원문은 docs/copy/email-templates.md</p>
<nav>${samples.map((m) => `<a href="#${m.key}">${esc(m.key)}</a>`).join("")}</nav>
${Object.entries(GROUPS)
  .map(([g, name]) => `<h2>${name}</h2>\n${samples.filter((m) => m.group === g).map(section).join("\n")}`)
  .join("\n")}
</body></html>`;
writeFileSync(OUT + "index.html", index);
console.log(`${OUT.replace(root, "")}index.html — 메일 ${samples.length}통 + 보기 ${extra.length}개`);
