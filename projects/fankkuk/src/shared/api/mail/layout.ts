import { mailText, type MailLine, type MailLink } from "./compose";

// 메일 공통 양식(2026-12-03 시안 · 2026-12-05 사용자 「메일도 해」로 대표 셋 승인 — 회원에게 가는 메일은 모두 이 양식으로 보낸다:
// 가입 환영 · 이메일 변경 안내 · 알림 메일 전부. 운영자에게 가는 메일(채널 인증 요청·1:1 문의 접수)은 짧은 사실 문장 그대로 compose 로 보낸다).
// 모든 메일이 같은 순서로 그려진다: 작은 로고 · 제목 · 짧은 설명 · 필요한 정보(있으면) · 행동 버튼(있으면) · 작은 안내 · 끝 줄(계정 설정·1:1 문의).
// 메일마다 다른 것은 MailContent 의 칸뿐이다 — 양식(색·간격·구조)은 이 파일 한 곳에서만 고친다.
//
// 정렬 기준(2026-12-03 사용자 「이메일은 중앙 정렬로 해줘라. 좌측정렬 이상하다」 — design-rules 52절):
// - 가운데: 로고 줄 · 삽화 · 인사 · 큰 제목 · 설명 · 버튼 · 작은 안내 · 끝 줄. 메일 한 통은 한 가지 일을 알리는 짧은 글이라
//   위에서 아래로 한 줄기로 읽히게 모은다.
// - 정보 줄(facts)만 표 모양 그대로: 라벨은 왼쪽, 값은 오른쪽 끝. 가운데로 모으면 라벨과 값의 줄이 안 맞아 비교가 안 된다.
//   그래서 값은 한 줄에 들어가는 짧은 값(건수·주문번호·날짜)만 받는다 — FACT_VALUE_MAX 를 넘으면 던진다.
//   기한·조건 같은 문장은 줄이지 말고 설명(body)에 문장 그대로 둔다.
// - 설명이 BODY_CENTER_MAX 줄을 넘으면 설명만 왼쪽 정렬 — 가운데 정렬은 줄 시작이 줄마다 달라 네 줄부터 읽기 어렵다.
//
// 메일 앱 호환(Gmail·네이버·Outlook):
// - 배치는 표(table)와 인라인 스타일로만. <style> 은 다크 모드·좁은 화면 보정에만 쓰고, 지워져도 내용이 그대로 읽힌다.
// - 스크립트·외부 스타일시트·웹폰트 없음 — 기기 기본 고딕으로 읽힌다.
// - 그림은 로고·삽화 둘뿐이고 HTTPS 절대 주소로 넣는다. 그림이 막혀도 제목·버튼·정보는 모두 글자다.
// 값은 docs/design/design-prompt.md 「토큰」: 하늘 #89CFF0(채움 버튼) · 진한 글자 #1F2937 · 연한 글자 #55606E ·
// 강조 글자 #0369A1 · 바탕 #F7F9FB · 카드 테두리 #DCE3EA · 반경 카드 16·버튼 12 · 간격 8의 배수.

export type MailFact = { label: string; value: string };
export type MailIllustration = { path: string; alt: string; width: number; height: number };

export type MailContent = {
  /** 받은편지함에서 제목 다음에 보이는 한 줄 — 제목을 되풀이하지 않고 개인정보를 넣지 않는다 */
  preheader: string;
  /** 「안녕하세요, 하루님.」 — 닉네임이 없으면 「안녕하세요.」 */
  greeting: string;
  /** 본문 맨 위 큰 제목. 첫 문장과 같은 말을 되풀이하지 않는다 */
  heading: string;
  /** 짧은 설명 — 한 줄에 한 문장 */
  body: readonly string[];
  /** 주문번호·건수·기한처럼 이 메일에 필요한 값만 */
  facts?: readonly MailFact[];
  /** 주요 행동 버튼 하나 — 누를 곳이 없는 메일(이메일 변경 안내처럼 알아채라는 안내)은 없다 */
  action?: MailLink;
  /** 버튼 아래 작은 안내(본인 확인·자세한 내용은 로그인 후 등) */
  notes?: readonly string[];
  /** 가입 환영 메일에만 — 사이트의 고양이 그림을 작게 */
  illustration?: MailIllustration;
  /** 끝 줄 — shared/config/mail-footer 의 mailFooterLines 그대로 */
  footer: readonly MailLine[];
};

/** 정보 줄 값의 최대 글자 수 — 휴대폰 폭(375)에서 라벨과 한 줄에 들어가는 길이 */
export const FACT_VALUE_MAX = 20;
/** 가운데 정렬로 두는 설명의 최대 줄 수 */
export const BODY_CENTER_MAX = 3;

const C = {
  bg: "#F7F9FB",
  card: "#FFFFFF",
  line: "#DCE3EA",
  ink: "#1F2937",
  sub: "#55606E",
  accent: "#0369A1",
  sky: "#89CFF0",
} as const;

const FONT = "-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','맑은 고딕',Dotum,sans-serif";
/** 한국어는 낱말 단위로 줄을 바꾸고, 아주 긴 닉네임·주문번호는 칸을 넘지 않게 끊는다 */
const WRAP = "word-break:keep-all;overflow-wrap:anywhere";

const ESCAPE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPE[c]!);

function safeHref(href: string): string {
  const url = new URL(href);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("메일 링크는 http(s) 주소만 쓴다");
  return esc(href);
}

/** 그림 주소 — 받는 사람이 열 수 있는 절대 주소여야 한다(로컬 파일 경로 금지) */
function assetUrl(assetOrigin: string, path: string): string {
  const url = new URL(path, assetOrigin);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("메일 그림은 http(s) 주소만 쓴다");
  return esc(url.href);
}

function footerHtml(lines: readonly MailLine[]): string {
  return lines
    .filter((l) => l !== "")
    .map((line) => {
      const segs = Array.isArray(line) ? line : [line];
      const inner = segs
        .map((s) =>
          typeof s === "string"
            ? esc(s)
            : `<a href="${safeHref(s.href)}" class="fk-link" style="color:${C.sub};text-decoration:underline">${esc(s.text)}</a>`,
        )
        .join("");
      return `<p class="fk-sub" style="margin:0 0 8px;font-size:14px;line-height:1.6;color:${C.sub};text-align:center;${WRAP}">${inner}</p>`;
    })
    .join("\n");
}

function factsHtml(facts: readonly MailFact[]): string {
  for (const f of facts) if ([...f.value].length > FACT_VALUE_MAX) throw new Error(`메일 정보 줄 값이 ${FACT_VALUE_MAX}자를 넘는다 — 문장은 설명(body)에 둔다: ${f.label}`);
  const rows = facts
    .map(
      (f, i) => `<tr>
  <td class="fk-sub fk-line" valign="top" style="padding:12px 16px 12px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:14px;line-height:1.6;color:${C.sub};white-space:nowrap;text-align:left">${esc(f.label)}</td>
  <td class="fk-ink fk-line" valign="top" style="padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:15px;line-height:1.6;color:${C.ink};font-weight:600;text-align:right;${WRAP}">${esc(f.value)}</td>
</tr>`,
    )
    .join("\n");
  return `<table role="presentation" class="fk-line" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px;border-top:1px solid ${C.line};border-bottom:1px solid ${C.line}">
${rows}
</table>`;
}

const STYLE = `<style>
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (max-width: 620px) {
    .fk-outer { padding: 16px 8px !important; }
    .fk-pad { padding-left: 24px !important; padding-right: 24px !important; }
    .fk-h1 { font-size: 22px !important; }
    .fk-btn { width: 100% !important; }
    .fk-btn a { display: block !important; }
  }
  @media (prefers-color-scheme: dark) {
    .fk-body, .fk-outer { background: #111827 !important; }
    .fk-card { background: #1F2937 !important; border-color: #374151 !important; }
    .fk-ink { color: #F3F4F6 !important; }
    .fk-sub, .fk-link { color: #C3CAD3 !important; }
    .fk-line { border-color: #374151 !important; }
  }
</style>`;

/** 메일 맨 위 작은 로고 — 사이트 로고(public/images/logo-mark.png)를 80px 로 줄인 것 */
export const MAIL_LOGO_PATH = "/images/email/logo-80.png";

/** HTML판 — 공통 양식에 메일별 칸을 채운다. 글자는 모두 이스케이프한다 */
export function renderMailHtml(m: MailContent, opts: { assetOrigin: string; logoPath?: string }): string {
  const logo = assetUrl(opts.assetOrigin, opts.logoPath ?? MAIL_LOGO_PATH);
  const illu = m.illustration
    ? `<img src="${assetUrl(opts.assetOrigin, m.illustration.path)}" width="${m.illustration.width}" height="${m.illustration.height}" alt="${esc(m.illustration.alt)}" style="display:block;border:0;outline:none;width:${m.illustration.width}px;height:${m.illustration.height}px;margin:0 auto 16px">`
    : "";
  const body = m.body.map((l) => esc(l)).join("<br>");
  const bodyAlign = m.body.length > BODY_CENTER_MAX ? "left" : "center";
  const notes = (m.notes ?? []).map((l) => esc(l)).join("<br>");
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(m.heading)}</title>
${STYLE}
</head>
<body class="fk-body" style="margin:0;padding:0;background:${C.bg};font-family:${FONT};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(m.preheader)}${"&#8199;&#65279;&#847; ".repeat(24)}</div>
<table role="presentation" class="fk-outer" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};padding:40px 16px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;table-layout:fixed">
<tr><td class="fk-pad" style="padding:0 8px 16px">
  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr>
    <td valign="middle" style="padding:0 8px 0 0"><img src="${logo}" width="32" height="32" alt="" style="display:block;border:0;width:32px;height:32px;border-radius:8px"></td>
    <td valign="middle" class="fk-ink" style="font-size:16px;font-weight:700;color:${C.ink};letter-spacing:-0.02em">팬꾹</td>
  </tr></table>
</td></tr>
<tr><td class="fk-card fk-pad" align="center" style="text-align:center;background:${C.card};border:1px solid ${C.line};border-radius:16px;padding:40px">
  ${illu}
  <p class="fk-sub" style="margin:0 0 8px;font-size:15px;line-height:1.6;color:${C.sub};${WRAP}">${esc(m.greeting)}</p>
  <h1 class="fk-h1 fk-ink" style="margin:0 0 ${body ? 16 : 32}px;font-size:24px;line-height:1.4;font-weight:700;color:${C.ink};letter-spacing:-0.02em;${WRAP}">${esc(m.heading)}</h1>
  ${body ? `<p class="fk-ink" style="margin:0 0 32px;font-size:16px;line-height:1.7;color:${C.ink};text-align:${bodyAlign};${WRAP}">${body}</p>` : ""}
  ${m.facts && m.facts.length ? factsHtml(m.facts) : ""}
  ${m.action ? buttonHtml(m.action) : ""}
  ${notes ? `<p class="fk-sub" style="margin:0;font-size:14px;line-height:1.6;color:${C.sub};${WRAP}">${notes}</p>` : ""}
</td></tr>
<tr><td class="fk-pad" style="padding:24px 8px 0">
${footerHtml(m.footer)}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function buttonHtml(action: MailLink): string {
  return `<table role="presentation" class="fk-btn" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 24px"><tr>
    <td align="center" bgcolor="${C.sky}" style="background:${C.sky};border-radius:12px">
      <a href="${safeHref(action.href)}" style="display:inline-block;padding:14px 28px;font-size:16px;line-height:20px;font-weight:700;color:${C.ink};text-decoration:none;border-radius:12px;mso-padding-alt:0">${esc(action.text)}</a>
    </td>
  </tr></table>`;
}

/** 텍스트판 — HTML 을 못 보는 메일 앱·스팸 필터용. 같은 내용을 같은 순서로, 링크는 이름 아래 주소.
 *  칸 사이는 빈 줄 하나 — 큰 제목이 설명 첫 줄에 붙어 한 문단으로 읽히지 않게. 빈 칸(설명 없음 등)은 빈 줄도 없다 */
export function renderMailText(m: MailContent): string {
  const part = (ls: readonly MailLine[]): MailLine[] => (ls.length ? [...ls, ""] : []);
  const lines: MailLine[] = [
    m.greeting,
    "",
    m.heading,
    "",
    ...part(m.body),
    ...part((m.facts ?? []).map((f) => `${f.label}: ${f.value}`)),
    ...part(m.action ? [m.action] : []),
    ...part(m.notes ?? []),
    ...m.footer,
  ];
  return mailText(lines);
}
