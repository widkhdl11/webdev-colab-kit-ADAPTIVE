// 메일 본문 한 벌로 텍스트판과 HTML판을 함께 만든다(2026-12-03 — 링크를 주소 대신 눌리는 글자로).
// 줄은 글자 조각과 링크 조각({ text, href })으로 적는다. 빈 글자("")는 빈 줄(문단 나눔)이다.
// - 텍스트판: 링크 조각은 이름만 그 자리에 두고, 그 줄 아래에 주소를 한 줄씩 적는다 — HTML 을 못 보는 메일 앱·스팸 필터용.
// - HTML판: 꾸밈 없이 글자와 링크만(그림·색 상자 없음). 글자는 모두 이스케이프하고, 링크 주소는 http(s) 만 받는다.
// 문구는 부르는 쪽이 정한다 — 이 파일은 모양만 만든다.

export type MailLink = { text: string; href: string };
export type MailSegment = string | MailLink;
/** 한 줄 — 글자 하나, 링크 하나, 또는 조각 여럿. "" 는 빈 줄 */
export type MailLine = MailSegment | readonly MailSegment[];

const segmentsOf = (line: MailLine): readonly MailSegment[] => (Array.isArray(line) ? line : [line as MailSegment]);
const isBlank = (line: MailLine) => line === "";

function assertHref(href: string): string {
  const url = new URL(href);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("메일 링크는 http(s) 주소만 쓴다");
  return href;
}

/** 텍스트판 — 링크는 이름을 그 자리에, 주소는 그 줄 아래에 */
export function mailText(lines: readonly MailLine[]): string {
  const out: string[] = [];
  for (const line of lines) {
    if (isBlank(line)) {
      out.push("");
      continue;
    }
    const segs = segmentsOf(line);
    out.push(segs.map((s) => (typeof s === "string" ? s : s.text)).join(""));
    for (const s of segs) if (typeof s !== "string") out.push(assertHref(s.href));
  }
  return out.join("\n");
}

const ESCAPE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPE[c]!);

const LINK_STYLE = "color:#1d6fd8;text-decoration:underline";
const BODY_STYLE = "font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:15px;line-height:1.7;color:#222";

/** HTML판 — 빈 줄로 문단을 나누고, 문단 안의 줄은 줄바꿈으로 */
export function mailHtml(lines: readonly MailLine[]): string {
  const paragraphs: string[][] = [[]];
  for (const line of lines) {
    if (isBlank(line)) {
      if (paragraphs[paragraphs.length - 1]!.length > 0) paragraphs.push([]);
      continue;
    }
    const html = segmentsOf(line)
      .map((s) => (typeof s === "string" ? escapeHtml(s) : `<a href="${escapeHtml(assertHref(s.href))}" style="${LINK_STYLE}">${escapeHtml(s.text)}</a>`))
      .join("");
    paragraphs[paragraphs.length - 1]!.push(html);
  }
  const body = paragraphs
    .filter((p) => p.length > 0)
    .map((p) => `<p style="margin:0 0 16px">${p.join("<br>")}</p>`)
    .join("\n");
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"></head><body style="margin:0;padding:24px;${BODY_STYLE}">\n${body}\n</body></html>`;
}
