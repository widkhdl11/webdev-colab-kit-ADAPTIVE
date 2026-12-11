import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MustDeliverNotice } from "./must-deliver-notice";

// 알림 설정 화면의 필수 알림 안내 (notifications INV-N6, my-account INV-A11, 2026-10-12 문제집 D7).
// 목록은 2026-12-11 끌 수 없는 알림 일곱 가지로 바뀌었다(notification-preferences INV-NP2). 안내 문장은 I4 가 새 설정 화면과 함께 고친다.

describe("필수 알림 안내", () => {
  it("INV-N6: 팬 화면 — 수신 설정과 관계없이 발송된다는 제목과 팬이 받는 필수 알림 목록", () => {
    const html = renderToStaticMarkup(<MustDeliverNotice audience="fan" id="must-fan" />);
    expect(html).toContain("<strong>필수 알림: ");
    expect(html).toContain("미도착 상자 · 추가 결제 요청 · 크리에이터가 보낸 선물 수락 요청 · 반송 주소 확인 · 결제 완료");
    // 목록과 필수 발송 안내를 함께 표시한다.
    expect(html).toContain("선물 진행·결제·상자 처리에 필요한 알림은 카카오톡 알림 설정과 관계없이 발송됩니다. 이메일로는 이메일 알림을 켠 경우에만 보냅니다.");
    expect(html).not.toContain("승인 요청");
    expect(html).toContain('id="must-fan"');
  });

  it("INV-N6 · INV-NP2 · N22: 크리에이터 화면 — 승인 요청·선물 수령 여부 확인·반송 주소 확인(추적 장치 발견은 2026-12-11 부터 끌 수 있다)", () => {
    const html = renderToStaticMarkup(<MustDeliverNotice audience="creator" id="must-creator" />);
    expect(html).toContain("선물 진행·결제·상자 처리에 필요한 알림은 카카오톡 알림 설정과 관계없이 발송됩니다. 이메일로는 이메일 알림을 켠 경우에만 보냅니다.");
    expect(html).toContain("승인 요청");
    expect(html).toContain("선물 수령 여부 확인");
    expect(html).not.toContain("추적 장치 발견");
    expect(html).toContain("반송 주소 확인");
    expect(html).not.toContain("return_address");
  });
});
