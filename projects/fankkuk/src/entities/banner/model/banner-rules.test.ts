import { describe, expect, it } from "vitest";
import { bannerKoreaToday } from "./banner-rules";
import { BANNER_ALT_MAX, BANNER_FRAME, BANNER_RATIO_TOLERANCE, BANNER_STATE_LABEL, bannerAltOk, bannerLinkKind, bannerRatioOk, isBannerSlot, parseAdminBanners, parsePublicBanners, toBannerViews } from "./banner";

// 광고 배너 규칙 (docs/specs/banners.md INV-Y2·Y3·Y4·Y6·Y8·Y11). DB 제약과 같은 답인지는 통합 시험(banners-db)이 같은 값을 둘에 넣어 본다.

describe("누르면 가는 곳 (INV-Y3)", () => {
  it("INV-Y3 (S3): /about·/#price 는 팬꾹 안, https://youtube.com/@haru 는 바깥", () => {
    expect(bannerLinkKind("/about")).toBe("internal");
    expect(bannerLinkKind("/#price")).toBe("internal");
    expect(bannerLinkKind("/")).toBe("internal");
    expect(bannerLinkKind("https://youtube.com/@haru")).toBe("external");
  });

  it.each(["javascript:alert(1)", "http://a.com", "//evil.com", "/\\evil.com", "data:text/html,x", "", "/ a", "https://", "https:///x", "HTTPS://a.com", "/a\u3000b", `/${"a".repeat(500)}`])(
    "INV-Y3 (S3b, 실패경로): %j → 저장 불가",
    (link) => {
      expect(bannerLinkKind(link)).toBeNull();
    },
  );
});

describe("자리와 그림 비율 (INV-Y4·Y11)", () => {
  it("INV-Y11: 자리는 main·side 둘뿐", () => {
    expect(isBannerSlot("main")).toBe(true);
    expect(isBannerSlot("side")).toBe(true);
    for (const v of ["top", "MAIN", "", null, undefined, 1]) expect(isBannerSlot(v)).toBe(false);
  });

  it("INV-Y4 (S4): 큰 배너 3:1 · 옆 세로 916:1717 — 저장 크기 자체와 어긋남 2% 안쪽은 된다", () => {
    expect(bannerRatioOk("main", BANNER_FRAME.main.width, BANNER_FRAME.main.height)).toBe(true);
    expect(bannerRatioOk("main", 3000, 1000)).toBe(true);
    expect(bannerRatioOk("side", 916, 1717)).toBe(true);
    expect(bannerRatioOk("side", BANNER_FRAME.side.width, BANNER_FRAME.side.height)).toBe(true);
    // 허용 폭 바로 안쪽(1.9%)
    expect(bannerRatioOk("main", Math.round(1000 * 3 * (1 + BANNER_RATIO_TOLERANCE - 0.001)), 1000)).toBe(true);
    expect(bannerRatioOk("main", Math.round(1000 * 3 * (1 - BANNER_RATIO_TOLERANCE + 0.001)), 1000)).toBe(true);
  });

  it("INV-Y4 (S11b, 실패경로): 정사각형·세로 그림을 큰 배너로, 가로 그림을 옆 세로 배너로 → 안 됨. 허용 폭 바로 바깥(2.1%)도 안 됨", () => {
    expect(bannerRatioOk("main", 900, 900)).toBe(false);
    expect(bannerRatioOk("main", 916, 1717)).toBe(false);
    expect(bannerRatioOk("side", 1760, 587)).toBe(false);
    expect(bannerRatioOk("side", 900, 900)).toBe(false);
    expect(bannerRatioOk("main", Math.round(1000 * 3 * (1 + BANNER_RATIO_TOLERANCE + 0.001)), 1000)).toBe(false);
    expect(bannerRatioOk("main", Math.round(1000 * 3 * (1 - BANNER_RATIO_TOLERANCE - 0.001)), 1000)).toBe(false);
    expect(bannerRatioOk("main", 0, 0)).toBe(false);
  });
});

describe("그림 속 글자 (INV-Y6)", () => {
  it("INV-Y6 (S6): 1자·200자(코드 포인트로 셈 — 이모지 한 개도 한 자)·「<b>x</b>」 는 된다", () => {
    expect(BANNER_ALT_MAX).toBe(200);
    expect(bannerAltOk("팬")).toBe(true);
    expect(bannerAltOk("가".repeat(BANNER_ALT_MAX))).toBe(true);
    expect(bannerAltOk("😀".repeat(BANNER_ALT_MAX))).toBe(true);
    expect(bannerAltOk("<b>x</b>")).toBe(true);
    expect(bannerAltOk("팬꾹. 팬의 마음을, 크리에이터에게.")).toBe(true);
  });

  it("INV-Y6 (S6b, 실패경로): 빈 값·공백만·201자·앞뒤 빈칸·줄바꿈 같은 제어 문자 → 안 됨", () => {
    for (const bad of ["", " ", "\u3000", "가".repeat(BANNER_ALT_MAX + 1), "😀".repeat(BANNER_ALT_MAX + 1), " 앞빈칸", "뒤빈칸 ", "한 줄\n두 줄", "탭\t", "\u2028"]) {
      expect(bannerAltOk(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("읽기 결과 (INV-Y2·Y6·Y8)", () => {
  const row = { id: "11111111-1111-4111-8111-111111111111", alt_text: "하루님 생일 주간", link: "/about", is_ad: false, image_path: "b-0123456789abcdef0123456789abcdef.webp" };

  it("INV-Y8: 공개 읽기 줄을 받은 순서 그대로 화면 값으로 — 그림은 공개 저장소 주소", () => {
    const rows = parsePublicBanners([row, { ...row, id: "22222222-2222-4222-8222-222222222222", is_ad: true }]);
    expect(rows?.map((b) => b.id)).toEqual(["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"]);
    const views = toBannerViews(rows!, "http://x");
    expect(views[1]).toMatchObject({ altText: "하루님 생일 주간", isAd: true, imageUrl: "http://x/storage/v1/object/public/banner-images/b-0123456789abcdef0123456789abcdef.webp" });
  });

  it("INV-Y2 (실패경로): 꼴이 다른 줄·규칙 밖 링크·이상한 그림 경로가 섞이면 null", () => {
    expect(parsePublicBanners([{ id: 1 }])).toBeNull();
    expect(parsePublicBanners([{ ...row, link: "javascript:alert(1)" }])).toBeNull();
    // INV-Y3 S3c: 링크 없음(null)은 받는다 — 화면은 누를 수 없는 그림으로 그린다
    expect(parsePublicBanners([{ ...row, link: null }])?.[0]?.link).toBeNull();
    expect(parsePublicBanners([{ ...row, link: "" }])).toBeNull();
    expect(parsePublicBanners([{ ...row, image_path: "../gift-photos/x.webp" }])).toBeNull();
    // INV-Y6: 그림 속 글자가 없거나 빈 줄도 꼴이 다른 줄이다
    expect(parsePublicBanners([{ ...row, alt_text: "" }])).toBeNull();
    const { alt_text: _alt, ...noAlt } = row;
    expect(parsePublicBanners([noAlt])).toBeNull();
    expect(parsePublicBanners(null)).toBeNull();
  });

  it("INV-Y2: 운영자 목록의 상태 이름 — 보이는 중·예정·끝남. 모르는 상태는 null", () => {
    const admin = { ...row, slot: "main", sort_order: 1, starts_on: "2026-10-01", ends_on: null };
    expect(parseAdminBanners([{ ...admin, state: "live" }, { ...admin, state: "scheduled" }, { ...admin, state: "ended" }])?.map((b) => BANNER_STATE_LABEL[b.state])).toEqual([
      "보이는 중",
      "예정",
      "끝남",
    ]);
    expect(parseAdminBanners([{ ...admin, state: "visible" }])).toBeNull();
  });

  it("INV-Y11 (실패경로): 운영자 목록에 모르는 자리(top)가 섞이면 null", () => {
    const admin = { ...row, slot: "side", sort_order: 1, starts_on: "2026-10-01", ends_on: null, state: "live" };
    expect(parseAdminBanners([admin])?.[0]?.slot).toBe("side");
    expect(parseAdminBanners([{ ...admin, slot: "top" }])).toBeNull();
  });
});

describe("기간을 끈 배너의 시작 날짜 — 한국 날짜 오늘", () => {
  it("UTC 로는 전날이어도 한국 날짜로 센다(INV-Y2 S2b 와 같은 기준)", () => {
    expect(bannerKoreaToday(new Date("2026-10-20T15:30:00Z"))).toBe("2026-10-21");
    expect(bannerKoreaToday(new Date("2026-10-20T14:59:00Z"))).toBe("2026-10-20");
  });
});
