// 390 폭에서 묶음 문구가 몇 줄인지, 한 줄 최대 몇 자인지 잰다. 읽기만(공개 화면 /terms 를 열어 사이트 글꼴을 쓴다).
import { createRequire } from "node:module";
const require = createRequire("C:/Users/PC/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/");
const { chromium } = require("playwright");
const W = 390;
const N = "별빛고양이"; // 이름 자리 예시(5자)
// [묶음, 역할, 글자 크기, 굵기, 안쪽 폭, 문구, 지금 정렬]
const items = [
  ["not-found", "제목", 24, 800, W - 32, "페이지를 찾을 수 없습니다", "가운데"],
  ["not-found", "본문", 16, 400, W - 32, "입력한 주소를 확인해 주세요. 페이지가 이동되거나 삭제되었을 수 있습니다.", "가운데"],
  ["error", "제목", 24, 800, W - 32, "화면을 불러오지 못했습니다", "가운데"],
  ["error", "본문", 16, 400, W - 32, "잠시 후 다시 시도해 주세요. 문제가 계속되면 고객센터로 문의해 주세요.", "가운데"],
  ["탈퇴한 크리에이터", "제목", 24, 800, W - 32, "탈퇴한 크리에이터입니다.", "가운데"],
  ["login 머리", "본문", 16, 400, W - 32, "아이디와 비밀번호로 로그인해 주세요.", "가운데"],
  ["password 머리", "본문", 16, 400, W - 32, "가입한 휴대폰 번호로 인증번호를 받아 새 비밀번호를 정합니다.", "가운데"],
  ["password 카드 안 줄", "본문", 16, 400, W - 80, "인증번호가 오지 않으면 support@fankkuk.com로 문의해 주세요.", "가운데"],
  ["약관 문의 판", "제목", 20, 700, W - 64, "개인정보처리방침에서 이해가 안 되는 부분이 있나요?", "가운데"],
  ["약관 문의 판", "본문", 16, 400, W - 64, "고객센터로 문의해 주세요.", "가운데"],
  ["creators 결과 없음", "제목", 20, 700, W - 80, "검색 결과가 없습니다", "가운데"],
  ["creators 결과 없음", "본문", 16, 400, W - 80, "검색어와 선택한 태그를 확인해 주세요.", "가운데"],
  ["gifts/with 다음 기념일", "본문", 16, 400, W - 80, "선물 받기 재개: 12월 25일", "가운데"],
  ["gift-boxes 안내 카드", "본문", 16, 400, W - 80, "로그인한 뒤 신청할 수 있습니다.", "가운데"],
  ["about 끝 행동(휴대폰)", "제목", 24, 800, W - 80, "팬꾹에서\n선물을 주고받아 보세요.", "가운데"],
  ["about 배송 혜택 줄", "본문", 16, 400, W - 96, "합리적인 비용으로 보내고,\n집 주소와 거주지역도 보호하세요.", "가운데"],
  ["about 배송 3단계(3번)", "본문", 14, 400, W - 64, "큰 상자를 열고 닉네임을 확인해 팬별 선물을 각 팬에게 보내요.", "가운데"],
  ["공용 빈 상태 me/revgifts", "본문", 16, 400, W - 80, "팔로우한 크리에이터가 보낸 선물은 이곳에 표시됩니다.", "가운데"],
  ["공용 빈 상태 creator/revgifts", "본문", 16, 400, W - 80, "나를 팔로우한 팬을 선택해 선물을 보낼 수 있습니다.", "가운데"],
  ["공용 빈 상태 creator/boxes", "본문", 16, 400, W - 80, "팬꾹에서 출고하면 상자별로 표시됩니다.", "가운데"],
  ["me/actions 빈 상태", "본문", 16, 400, W - 80, "확인할 항목이 생기면 이곳에 표시됩니다.", "가운데"],
  ["me/following 빈 상태", "본문", 16, 400, W - 80, "선물을 보낼 크리에이터를 찾아 팔로우해 주세요.", "가운데"],
  ["creator/log 빈 상태(.empty)", "본문", 16, 400, W - 80, "주소 열람 기록이 없습니다. 송장 출력 시 기록됩니다.", "가운데"],
  ["팔로우 취소 대화 상자", "본문", 16, 400, W - 80, `${N}님을 팔로우 목록에서 삭제합니다.`, "가운데"],
  ["gifts/new 상태 카드(인증 전)", "본문", 16, 400, W - 82, "채널 인증을 마친 크리에이터에게만 선물을 보낼 수 있습니다.", "가운데"],
  ["gifts/new 상태 카드(쉬는 중)", "본문", 16, 400, W - 82, "선물 받기 일시 중단 · 12월 25일부터 재개", "가운데"],
  ["gifts/new 검색 0건", "본문", 14, 400, W - 66, "검색 결과가 없습니다. 팔로우한 크리에이터만 선택할 수 있습니다.", "가운데"],
  ["운영자 「PC에서 써 주세요」", "본문", 15, 400, W - 64, "운영자 화면은 넓은 화면에서 쓰도록 만들었어요. 1024px 이상 화면에서 열어 주세요.", "가운데"],
  // ---- 고치는 안을 적용하면 바뀔 후보(지금 왼쪽) ----
  ["password 완료", "본문", 16, 400, W - 112, "모든 기기에서 로그아웃됐습니다. 새 비밀번호로 로그인해 주세요.", "왼쪽"],
  ["password 만료", "본문", 16, 600, W - 148, "확인 시간이 지났습니다. 인증번호를 다시 받아 주세요.", "왼쪽"],
  ["password 이용 불가", "본문", 16, 600, W - 148, "지금은 비밀번호 찾기를 이용할 수 없습니다. 고객센터로 문의해 주세요.", "왼쪽"],
  ["me/email/confirm 처음", "본문", 16, 400, W - 32, "‘이메일 주소 확인’을 누르면 이 주소가 계정 이메일로 등록됩니다.", "왼쪽"],
  ["me/email/confirm 완료", "본문", 16, 400, W - 32, "이메일 주소(fan.example@gmail.com)가 확인되었습니다.", "왼쪽"],
  ["me/email/confirm 링크 무효", "본문", 16, 400, W - 32, "사용할 수 없는 링크입니다. 이메일 주소는 계정 설정에서 저장하면 바로 바뀝니다.", "왼쪽"],
  ["me/email/confirm 로그인 전", "본문", 16, 400, W - 32, "확인 메일을 받은 계정으로 로그인한 뒤 메일의 링크를 다시 눌러 주세요.", "왼쪽"],
  ["카카오톡 연결 완료(가입·설정)", "본문", 16, 400, W - 80, "앞으로 선물 승인 요청을 카카오톡으로 받기 위한 연결이에요.", "왼쪽"],
  ["카카오톡 연결 완료 초록 칸", "본문", 16, 600, W - 80 - 32 - 32, "카카오톡 인증 알림 연결이 완료되었습니다.", "왼쪽"],
  ["gift-boxes 상태 카드(마감)", "본문", 16, 400, W - 80, "이번 선물함은 마감됐어요.", "왼쪽"],
  ["gift-boxes 상태 카드(팔로우 필요)", "본문", 16, 400, W - 80, "팔로우한 팬만 신청할 수 있습니다.", "왼쪽"],
  ["gift-boxes 주소 키 없음", "본문", 16, 400, W - 80, "현재 주소를 등록할 수 없습니다. 고객센터로 문의해 주세요.", "왼쪽"],
  ["받은 선물 결과(만료)", "본문", 16, 400, W - 80, `7일 이내 선택하지 않아 수락하지 않은 것으로 처리되었습니다. ${N}님에게는 이유를 알리지 않습니다.`, "왼쪽"],
  ["받은 선물 결과(거절)", "본문", 16, 400, W - 80, `거절 사유는 ${N}님에게 공개되지 않습니다.`, "왼쪽"],
  ["보낸 선물 결제 완료 줄", "본문", 16, 600, W - 66, "결제가 완료되었습니다. 승인 전에 팬꾹으로 발송하려면 ‘먼저 보내기’를 눌러 주세요.", "왼쪽"],
  ["creator/revgifts 결제 완료 판", "본문", 16, 400, W - 82, "결제가 완료되었습니다. 팬마다 상자를 따로 포장해 아래에 안내된 팬별 팬꾹 주소로 보내 주세요.", "왼쪽"],
  ["support 문의 등록 완료", "본문", 16, 400, W - 32, "문의가 등록되었습니다. 답변은 ‘내 문의’에서 확인할 수 있습니다.", "왼쪽"],
  ["support 문의 제한", "본문", 16, 400, W - 32, "현재 1:1 문의 이용이 제한되어 있습니다. 기존 문의와 답변은 ‘내 문의’에서 확인할 수 있습니다.", "왼쪽"],
  ["home 빈 카드", "본문", 16, 600, W - 120, "팔로우한 크리에이터가 없습니다.", "왼쪽"],
  ["login 링크 만료 알림", "본문", 16, 600, W - 112, "로그인 링크가 만료됐습니다.", "왼쪽"],
  ["login 정지 알림", "본문", 16, 600, W - 112, "이용이 정지된 계정입니다. 고객센터 이메일(support@fankkuk.com)로 문의해 주세요.", "왼쪽"],
  ["revgift-boxes 그림 아래 글(2번)", "본문", 16, 400, W - 80, "도착한 선물을 하나씩 재서 명세서를 만들고, 그 금액을 한 번 결제합니다. 미리 결제하지 않습니다.", "왼쪽"],
  ["creator/boxes 값 칸 설명", "본문", 14, 400, W - 80, "답장은 선택 사항입니다.", "왼쪽"],
];
const browser = await chromium.launch();
const page = await (await browser.newContext({ locale: "ko-KR", viewport: { width: W, height: 844 } })).newPage();
await page.goto("http://localhost:3000/terms", { waitUntil: "networkidle", timeout: 120000 });
await page.evaluate(() => document.fonts.ready);
const fam = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
const res = await page.evaluate((items) => items.map(([g, role, fs, fw, w, text, now]) => {
  const d = document.createElement("div");
  Object.assign(d.style, { position: "absolute", left: "0", top: "0", width: w + "px", fontSize: fs + "px", fontWeight: fw, lineHeight: "1.6", wordBreak: "keep-all", overflowWrap: "anywhere", whiteSpace: "pre-line", textWrap: role === "제목" ? "balance" : "pretty" });
  d.textContent = text; document.body.appendChild(d);
  const node = d.firstChild; const r = document.createRange(); const lines = new Map();
  for (let i = 0; i < text.length; i++) { if (text[i] === "\n") continue; r.setStart(node, i); r.setEnd(node, i + 1); const rc = r.getClientRects()[0]; if (!rc) continue; const k = Math.round(rc.top); lines.set(k, (lines.get(k) ?? 0) + 1); }
  d.remove();
  return { g, role, fs, w, now, lines: lines.size, maxChars: Math.max(...lines.values()) };
}), items);
console.log("font:", fam.slice(0, 60), "| loaded:", await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family).join(",")));
for (const x of res) console.log(`${x.now}\t${x.g}\t${x.role}\t${x.fs}px\t폭${x.w}\t${x.lines}줄\t최대 ${x.maxChars}자`);
await browser.close();
