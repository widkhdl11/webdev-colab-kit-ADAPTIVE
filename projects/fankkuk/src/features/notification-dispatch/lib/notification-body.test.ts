import { describe, expect, it } from "vitest";
import { isMustDeliver } from "@/entities/notification/model/delivery-policy";
import { FACT_VALUE_MAX } from "@/shared/api/mail/layout";
import { buildNotificationBody, NOTIFICATION_KINDS, type NotificationBodyInput } from "./notification-body";

// 알림 본문 틀 (notifications INV-N1·N9). 본문은 잠금 화면·메일함·대행사 서버에 남는다 —
// 들어갈 수 있는 값은 종류·받는 사람 자신의 닉네임·주문번호·고정 경로뿐이다. 묶음 알림(승인 요청·재알림·하루 묶음)은 주문번호 대신 건수(notification-batching INV-NB3).

const ORIGIN = "https://fankkuk.example.com";
const base = { nickname: "하루", orderNo: "FC-7K3M9", appOrigin: ORIGIN } as const;

function inputFor(kind: NotificationBodyInput["kind"], round: 1 | 2 | 3 = 1): NotificationBodyInput {
  return {
    ...base,
    kind,
    round,
    // 승인 요청·재알림(notification-batching INV-NB1·NB2)은 보내는 순간의 승인 대기 건수, 재알림은 남은 일수, 하루 묶음(INV-NB5)은 소식 건수
    waitingCount: kind === "approval_request" || kind === "approval_reminder" ? 3 : null,
    daysLeft: kind === "approval_reminder" ? 2 : null,
    itemCount: kind === "status_digest" ? 4 : null,
    // 출고(INV-NB6 ③)는 이번 발송 묶음의 상자 수와 결제 전체 상자 수 — 꺼낼 때 DB 가 정한 값
    boxCount: kind === "shipped" ? 2 : null,
    totalBoxCount: kind === "shipped" ? 3 : null,
    recipientIsCreator: false,
    undeliveredReason: kind === "gift_undelivered" ? "declined" : null,
    // 보낸 사람 이름 — 역조공 받기(INV-N20)는 보낸 크리에이터, 승인 요청·재알림은 맨 앞 팬(2026-11-04)만 기본으로 넣는다.
    // 답장 도착의 크리에이터 이름은 그 시험에서 넣는다. 다른 종류는 비어 있다
    // 승인함(INV-N24)은 승인한 크리에이터 이름이 늘 있다
    senderName: kind === "revgift_offer" || kind === "gift_approved" ? "모모" : kind === "approval_request" || kind === "approval_reminder" ? "별빛" : null,
    senderCount: kind === "approval_request" || kind === "approval_reminder" ? 1 : null,
    // 반송 주소 재알림(INV-N22)만 처분 예정 시각(반송 대기 + 30일)을 받는다
    disposeDueAt: kind === "return_address_reminder" ? "2026-11-16T03:00:00Z" : null,
    // 추가 결제 요청(INV-N18, 2026-12-09)만 추가 금액과 결제 기한을 받는다 — 꺼낼 때 DB 가 정한 값
    amountKrw: kind === "difference_due" ? 12000 : kind === "revgift_box_invoice" ? 48600 : null,
    dueAt: kind === "difference_due" || kind === "revgift_box_invoice" ? "2026-11-20T03:00:00Z" : null,
    mustDeliver: isMustDeliver(kind),
  };
}

const SENDABLE = NOTIFICATION_KINDS.filter((k) => k !== "in_transit" && k !== "delivered");
/** 주문번호가 없는 알림 — 묶음 알림(notification-batching INV-NB3)은 건수만, 문의 답변·채널 인증 안내·선물함 결제 요청(INV-N25·N26·N27)은 주문이 없다 */
const ORDERLESS: readonly string[] = ["approval_request", "approval_reminder", "status_digest", "inquiry_reply", "channel_verify", "revgift_box_invoice"];
/** 선물 이야기가 아닌 알림 — 「선물의 자세한 내용은 메일에 포함하지 않습니다」 안내를 붙이지 않는다 */
const NOT_GIFT: readonly string[] = ["inquiry_reply", "channel_verify"];

describe("알림 본문 틀 (INV-N1)", () => {
  it("INV-N1 (S1): 종류마다 주문번호·받는 사람 닉네임·링크만 — 품목·상대방·운송장·주소·전화·메일 꼴이 없다", () => {
    for (const kind of SENDABLE) {
      const b = buildNotificationBody(inputFor(kind));
      // HTML판의 보이는 글자까지 — 받은편지함 미리보기 한 줄은 HTML판에만 있다(공통 양식, 2026-12-05)
      const all = [b.subject, b.text, b.buttonLabel, b.link, b.html.replace(/<head>[\s\S]*?<\/head>/, "").replace(/<[^>]+>/g, "\n")].join("\n");
      // 묶음 알림은 주문번호를 넘겨도 쓰지 않는다(INV-NB3)
      if (ORDERLESS.includes(kind)) expect([kind, all.includes("FC-7K3M9")]).toEqual([kind, false]);
      else expect(all).toContain("FC-7K3M9");
      expect(all).toContain("하루");
      // 추적 장치 발견(hold)은 그 크리에이터에게 신고할지 묻는 알림이라 「추적 장치」를 쓴다(INV-N13, 2026-10-17 카드 d100) — 그 밖의 종류에는 없다.
      // 승인 요청·재알림은 보낸 팬 이름이 들어간다(2026-11-04) — 그 두 종류는 아래 S3 시험이 본다
      const withFan = kind === "approval_request" || kind === "approval_reminder";
      const banned = ["향수", ...(withFan ? [] : ["별빛"]), ...(kind === "hold" ? [] : ["추적 장치"]), "블루투스"];
      for (const word of banned) expect(all).not.toContain(word);
      expect(all).not.toMatch(/01[016789]-?\d{3,4}-?\d{4}/); // 휴대폰 번호 꼴
      expect(all).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/); // 메일 주소 꼴
      expect(all).not.toMatch(/\d{10,}/); // 운송장 번호 꼴(숫자 열 자리 이상)
    }
  });

  it("INV-N1 (S1b): 틀은 정해진 칸 말고는 받지 않는다 — 다른 칸을 넘기면 타입 오류이고 본문에 섞이지 않는다", () => {
    const b = buildNotificationBody({
      ...inputFor("arrived"),
      // @ts-expect-error 본문 틀에는 품목·상대방·주소 칸이 없다
      itemName: "향수",
      senderNickname: "별빛",
      address: "서울시 어딘가 1",
    });
    expect([b.subject, b.text, b.buttonLabel, b.link].join("\n")).not.toMatch(/향수|별빛|서울시/);
  });

  it("INV-NB3 · INV-NB1 (S3): 승인 요청 — 보낸 팬 표기·건수와 [승인 화면 열기]만, 주문번호·선물 종류·개수가 없다", () => {
    const b = buildNotificationBody({
      ...inputFor("approval_request"),
      senderCount: 3,
      // @ts-expect-error 본문 틀에는 선물 칸이 없다
      itemKind: "향수",
      boxCount: 2,
    });
    expect(b.subject).toBe("[팬꾹] 선물 승인 요청 안내");
    // 인사 · 큰 제목 · 설명 · 정보 줄(공통 양식 — 2026-12-05 「메일도 해」)
    expect(b.text.split("\n").slice(0, 5)).toEqual(["안녕하세요, 하루님.", "", "승인을 기다리는 선물이 있습니다", "", "별빛님 외 2명이 선물을 보내기 위해 승인을 요청했습니다."]);
    expect(b.text).toContain("\n\n승인 대기: 총 3건\n\n");
    expect(b.buttonLabel).toBe("승인 화면 열기");
    expect(b.text).toContain("선물의 자세한 내용은 메일에 포함하지 않습니다");
    expect(b.text).not.toContain("수신 설정과 관계없이"); // 꼭 가는 알림이어도 메일 끝 줄은 같다(2026-12-03)
    for (const word of ["FC-7K3M9", "주문번호", "향수", "2개", "상자"]) expect([word, b.text.includes(word) || b.subject.includes(word)]).toEqual([word, false]);
  });

  it("INV-NB3 (실패경로): 보낸 팬 이름이 비면 이메일은 이름 없는 문장으로 간다 — 꼭 가는 알림이라 막지 않고, 빈 이름(「님이」)을 쓰지 않는다", () => {
    for (const kind of ["approval_request", "approval_reminder"] as const) {
      for (const over of [{ senderName: null }, { senderName: " " }, { senderCount: null }, { senderCount: 0 }]) {
        const b = buildNotificationBody({ ...inputFor(kind), ...over });
        // 이름 없는 문장 — 승인 요청은 「팬이 …」, 재알림은 「팬의 …」(2026-12-03 메일 문구)
        const nameless = kind === "approval_request" ? "팬이 " : "팬의 ";
        expect([kind, b.text.split("\n")[4]!.startsWith(nameless), /(^|\s)님/.test(b.text)]).toEqual([kind, true, false]);
      }
    }
  });

  it("INV-NB1: 창 첫 통(1)과 끝 통(2)은 같은 본문 — 보낸 팬과 건수만 그 통의 값", () => {
    const first = buildNotificationBody(inputFor("approval_request", 1));
    const last = buildNotificationBody({ ...inputFor("approval_request", 2), waitingCount: 5, senderCount: 2 });
    expect(last.subject).toBe(first.subject);
    expect(last.text).toBe(first.text.replace("승인 대기: 총 3건", "승인 대기: 총 5건").replace("별빛님이", "별빛님 외 1명이"));
  });

  it("INV-NB2 · INV-NB3 (S2c): 승인 재알림 — 보낸 팬·「승인 대기: 총 N건」·「X일 뒤에는 … 자동으로 반려」, 주문번호 없음, 꼭 가는 알림", () => {
    const b = buildNotificationBody({ ...inputFor("approval_reminder"), waitingCount: 3, daysLeft: 1 });
    expect(b.subject).toBe("[팬꾹] 선물 승인 기한 안내");
    expect(b.text.split("\n").slice(0, 10)).toEqual([
      "안녕하세요, 하루님.",
      "",
      "승인 기한이 다가오고 있습니다",
      "",
      "별빛님의 선물 요청이 아직 승인 대기 중입니다.",
      "1일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다.",
      "선물 내용을 확인한 뒤 승인하거나 거절해 주세요.",
      "",
      "승인 대기: 총 3건",
      "",
    ]);
    expect(b.buttonLabel).toBe("승인 화면 열기");
    expect(b.text).not.toContain("수신 설정과 관계없이"); // 꼭 가는 알림이어도 메일 끝 줄은 같다(2026-12-03)
    expect(b.text).not.toContain("FC-7K3M9");
  });

  it("INV-NB1 · INV-NB2 (실패경로): 건수·남은 일수가 없거나 0 이하면 만들지 않는다 — 대기 0건 통을 보내지 않는다", () => {
    expect(() => buildNotificationBody({ ...inputFor("approval_request"), waitingCount: null })).toThrow();
    expect(() => buildNotificationBody({ ...inputFor("approval_request"), waitingCount: 0 })).toThrow();
    expect(() => buildNotificationBody({ ...inputFor("approval_reminder"), daysLeft: null })).toThrow();
    expect(() => buildNotificationBody({ ...inputFor("approval_reminder"), daysLeft: 0 })).toThrow();
    expect(() => buildNotificationBody({ ...inputFor("approval_reminder"), waitingCount: 0 })).toThrow();
  });

  it("INV-NB5 ② · INV-NB3 (S5b): 하루 묶음(「한 번에 받기」) — 받는 크리에이터 닉네임·승인 대기 건수·처리할 일 링크만, 어느 선물인지·보낸 팬은 없다, 끌 수 있는 알림", () => {
    const creator = buildNotificationBody({ ...inputFor("status_digest"), recipientIsCreator: true });
    expect(creator.subject).toBe("[팬꾹] 오늘의 승인 대기 안내");
    expect(creator.text.split("\n").slice(0, 3)).toEqual(["안녕하세요, 하루님.", "", "승인을 기다리는 선물이 4건 있습니다"]);
    expect(creator.text).toContain("승인 대기: 총 4건");
    expect(creator.buttonLabel).toBe("승인 화면 열기");
    expect(creator.link).toBe(`${ORIGIN}/creator/actions`);
    expect(creator.text).toContain("이메일 알림은 계정 설정에서 변경할 수 있습니다.");
    expect(creator.text).not.toContain("필수 알림");
    expect(creator.text).not.toContain("FC-7K3M9");
    expect(creator.text).not.toContain("별빛");
    // 링크는 받는 사람과 상관없이 처리할 일 — 팬 선물 목록으로 가지 않는다(2026-12-11 부터 크리에이터만 받는다)
    expect(buildNotificationBody(inputFor("status_digest")).link).toBe(`${ORIGIN}/creator/actions`);
  });

  it("INV-NB5 (실패경로): 승인 대기 건수가 없거나 0 이하면 하루 묶음을 만들지 않는다", () => {
    expect(() => buildNotificationBody({ ...inputFor("status_digest"), itemCount: null })).toThrow();
    expect(() => buildNotificationBody({ ...inputFor("status_digest"), itemCount: 0 })).toThrow();
  });

  it("INV-N1: 묶음 칸(건수·남은 일수)은 다른 종류의 본문에 섞이지 않는다", () => {
    const arrived = buildNotificationBody({ ...inputFor("arrived"), waitingCount: 7, daysLeft: 6, itemCount: 9 });
    expect(arrived.text).not.toMatch(/7건|6일|9건/);
  });

  it("INV-N3: 배송중·수령은 받는 사람(팬·크리에이터)마다 경로가 달라 아직 만들지 않는다 — 택배사 연결 때 정한다", () => {
    expect(() => buildNotificationBody(inputFor("in_transit"))).toThrow(/아직/);
    expect(() => buildNotificationBody(inputFor("delivered"))).toThrow(/아직/);
  });
});

describe("알림 링크 (INV-N9)", () => {
  it("INV-N9 · INV-NB4 (S9c, S4): 링크는 설정의 사이트 주소 + 고정 경로(+주문번호)뿐 — 물음표 뒤 값은 없고(승인 요청도 주문 없이 승인 대기 목록), 조각은 「지금 할 일」 칸의 고정 조각 #todo 만(action-center INV-J13)", () => {
    const paths = new Map(SENDABLE.map((k) => [k, new URL(buildNotificationBody(inputFor(k)).link)]));
    const TODO_KINDS: readonly string[] = ["revgift_offer", "box_no_code"];
    // 문의 답변은 고객센터 「내 문의」 칸(INV-N25), 채널 인증 안내는 프로필 채널 탭의 인증 칸(INV-N26) — 둘 다 고정 주소(값이 들어가는 자리가 없다)
    const FIXED: ReadonlyMap<string, [string, string, string]> = new Map([
      ["inquiry_reply", ["/support/inquiry", "", ""]],
      ["channel_verify", ["/creator/profile", "?tab=channel", "#verify"]],
    ]);
    for (const [kind, url] of paths) {
      expect(url.origin).toBe(ORIGIN);
      const fixed = FIXED.get(kind);
      if (fixed) {
        expect([kind, url.pathname, url.search, url.hash]).toEqual([kind, ...fixed]);
        continue;
      }
      expect([kind, url.search]).toEqual([kind, ""]);
      expect([kind, url.hash]).toEqual([kind, TODO_KINDS.includes(kind) ? "#todo" : ""]);
    }
    // 승인 요청·확인할 선물은 크리에이터 처리할 일(2026-10-16 — 「승인 대기」 메뉴가 없어짐, action-center INV-J5)
    expect(paths.get("approval_request")!.pathname).toBe("/creator/actions");
    expect(paths.get("approval_reminder")!.pathname).toBe("/creator/actions");
    expect(paths.get("creator_check")!.pathname).toBe("/creator/actions");
    expect(paths.get("hold")!.pathname).toBe("/creator/actions");
    for (const k of ["arrived", "inspected", "shipped", "box_arrived"] as const) expect(paths.get(k)!.pathname).toBe("/gifts/FC-7K3M9");
  });

  it("INV-N13 (S13): 팬의 「돌려보낼 상자」 알림 — 선물 상세 링크, 돌려받을 주소를 확인해 달라는 말뿐이고 무엇이 나왔는지·신고 선택은 없다", () => {
    const b = buildNotificationBody(inputFor("hold_fan"));
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.subject).toBe("[팬꾹] 검수 미통과 상자 반송 안내");
    expect(b.text).toContain("검수를 통과하지 못한 상자가 있습니다");
    expect(b.text).toContain("상자를 돌려받을 주소를 확인해 주세요.");
    // 2026-10-17 부터 반송 주소를 확인해야 반송 송장이 나간다 — 「보내신 주소로 돌려보내요」(원 송장 주소)는 틀린 말이 된다
    expect(b.text).not.toContain("보내신 주소로");
    for (const word of ["추적", "블루투스", "금속", "크리에이터가", "168시간", "보관", "신고"]) expect(b.text).not.toContain(word);
  });

  it("INV-N13 (S13): 크리에이터의 추적 장치 발견 알림 — 신고할지 정해 달라는 말과 7일 기한, 처리할 일 링크. 보낸 팬은 없다", () => {
    // 보낸 팬의 닉네임을 칸 밖으로 실제로 넘겨도 본문에 섞이지 않는다 — 넘기지 않으면 「별빛」 부재는 늘 참이다
    const b = buildNotificationBody({
      ...inputFor("hold"),
      // @ts-expect-error 본문 틀에는 보낸 팬 칸이 없다
      senderNickname: "별빛",
      fanNickname: "별빛",
    });
    expect(new URL(b.link).pathname).toBe("/creator/actions");
    expect(b.subject).toBe("[팬꾹] 추적 장치 발견 및 신고 여부 확인");
    expect(b.text).toContain("검수 중 추적 장치가 발견되었습니다");
    // 스펙 문장의 「보낸 분」은 용어집 2절에서 쓰지 않는 말이라 「보낸 사람」으로 쓴다
    expect(b.text).toContain("신고 여부를 선택해 주세요.\n검수 완료 후 7일 이내에 선택하지 않으면 반송됩니다.");
    for (const word of ["위치 추적기", "블루투스", "보관", "별빛", "보낸 분에게"]) expect([word, b.text.includes(word) || b.subject.includes(word)]).toEqual([word, false]);
  });

  it("INV-N15 (S15): 도착하지 않은 상자 알림(7·14일) — 선물 상세 링크, 「아직 선물이 팬꾹에 도착하지 않았습니다」와 30일이 지나면 닫히고 그 상자 금액을 돌려준다는 말뿐이다", () => {
    const b = buildNotificationBody({
      ...inputFor("box_missing"),
      // @ts-expect-error 본문 틀에는 받는 주소 칸이 없다
      addressCode: "K7M3XA",
    });
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.subject).toBe("[팬꾹] 미도착 상자 처리 안내");
    expect(b.text).toContain("아직 선물이 팬꾹에 도착하지 않았습니다");
    expect(b.text).not.toContain("5일 뒤");
    expect(buildNotificationBody(inputFor("box_missing", 2)).text).toBe(b.text);
    expect(b.text).toContain("결제 후 30일이 지나도 도착하지 않은 상자는 접수가 종료됩니다.\n해당 상자의 결제 금액은 환불됩니다.");
    expect(b.text).toContain("상자가 하나도 도착하지 않았다면 선물이 취소됩니다.\n이 경우 결제 금액 전액이 환불됩니다.");
    expect(b.text).not.toContain("K7M3XA");
    expect(b.text).not.toMatch(/[3479ACDEFHJKMNPRTWXY]{6}/);
  });

  it("INV-N15 (S15): 25일 차례는 마감 안내 — 「5일 뒤 선물이 자동으로 취소되고 환불됩니다」와 같은 두 문장·선물 상세 링크", () => {
    const b = buildNotificationBody(inputFor("box_missing", 3));
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.subject).toBe("[팬꾹] 미도착 선물 자동 취소 예정 안내");
    expect(b.text).toContain("5일 뒤 선물이 자동으로 취소되고 환불됩니다");
    expect(b.text).toContain("결제 후 30일이 지나도 도착하지 않은 상자는 접수가 종료됩니다.\n해당 상자의 결제 금액은 환불됩니다.");
    expect(b.text).toContain("상자가 하나도 도착하지 않았다면 선물이 취소됩니다.\n이 경우 결제 금액 전액이 환불됩니다.");
    expect(b.text).not.toContain("아직 선물이 팬꾹에 도착하지 않았습니다");
  });

  it("INV-N18 (S18, 2026-12-09): 차액 결제 요청 알림 — 선물 상세 링크, 추가 금액과 결제 기한 날짜(서울)가 들어가고 상자 크기는 없다", () => {
    const b = buildNotificationBody({
      ...inputFor("difference_due"),
      amountKrw: 2000,
      // 서울 11월 21일 00시 30분 — UTC 날짜(20일)가 아니라 서울 날짜로 쓴다
      dueAt: "2026-11-20T15:30:00Z",
      // @ts-expect-error 본문 틀에는 실측 구간 칸이 없다
      measuredTier: "medium",
    });
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.subject).toBe("[팬꾹] 상자 크기에 따른 추가 결제 안내");
    expect(b.text).toContain("보내신 상자가 신청한 크기보다 커서 추가 결제가 필요합니다.");
    expect(b.text).toContain("추가 결제를 완료하면 크리에이터에게 발송합니다.");
    expect(b.text).toContain("추가 금액: 2,000원");
    expect(b.text).toContain("결제 기한: 11월 21일 오전 12시 30분"); // 기한은 시각까지(2026-12-14 INV-N1)
    expect(b.text).toContain("결제 기한까지 결제하지 않으면 보내신 주소로 반송됩니다."); // 날짜는 정보 줄에 한 번만(화면 문구 규칙 5)
    expect(isMustDeliver("difference_due")).toBe(true); // 꼭 가는 알림이다(INV-N6, 2026-10-12) — 메일 문구는 같다(2026-12-03)
    for (const word of ["중형", "medium", "소형", "대형", "11월 20일"]) expect(b.text).not.toContain(word);
  });

  it("INV-N18 (실패경로): 추가 금액이 없거나 0 이하면 만들지 않는다 — 기한이 아직 없으면(검수 완료 전) 날짜 대신 「7일 안에」", () => {
    for (const amountKrw of [null, 0, -100, 1.5]) expect(() => buildNotificationBody({ ...inputFor("difference_due"), amountKrw })).toThrow(/추가 금액/);
    const b = buildNotificationBody({ ...inputFor("difference_due"), dueAt: null });
    expect(b.text).toContain("추가 금액: 12,000원");
    expect(b.text).not.toContain("결제 기한:");
    expect(b.text).toContain("7일 안에 결제하지 않으면 보내신 주소로 반송됩니다.");
  });

  it("INV-N1 · INV-N18 · INV-N23 · INV-N27: 금액 칸은 추가 결제 요청·선물함 결제 요청에만, 기한 칸은 그 둘과 결제 완료(상자 보낼 기한)에만 들어간다", () => {
    for (const kind of SENDABLE.filter((k) => k !== "difference_due" && k !== "revgift_box_invoice")) {
      const b = buildNotificationBody({ ...inputFor(kind), amountKrw: 34567, dueAt: "2026-03-03T03:00:00Z" });
      const all = [b.subject, b.text].join("\n");
      expect([kind, /34,?567/.test(all), /3월 3일/.test(all)]).toEqual([kind, false, kind === "payment_done"]);
    }
  });

  it("INV-N27 (S27a): 선물함 결제 요청 — 도착·실측 소식, 결제 금액·결제 기한(서울 시각), 지금 할 일 링크. 주문번호·선물함 이름 칸은 없다", () => {
    const b = buildNotificationBody({
      ...inputFor("revgift_box_invoice"),
      amountKrw: 48600,
      // 서울 11월 21일 00시 30분 — UTC 날짜(20일)가 아니라 서울 시각으로 쓴다
      dueAt: "2026-11-20T15:30:00Z",
      // @ts-expect-error 본문 틀에는 선물함 이름 칸이 없다
      boxName: "생일 선물함",
    });
    expect(new URL(b.link).pathname).toBe("/creator/actions");
    expect(b.subject).toBe("[팬꾹] 선물함 결제 요청");
    expect(b.buttonLabel).toBe("지금 할 일 보기");
    expect(b.text).toContain("선물함 선물이 팬꾹에 도착해 실측을 마쳤습니다");
    expect(b.text).toContain("결제 금액: 48,600원");
    expect(b.text).toContain("11월 21일 오전 12시 30분까지 결제해 주세요."); // 기한은 시각까지(2026-12-14 INV-N1)
    expect(b.text.match(/11월 21일/g)).toHaveLength(1); // 날짜는 한 번만(화면 문구 규칙 5)
    expect(b.text).toContain("기한까지 결제하지 않으면 선물을 착불로 돌려보냅니다.");
    expect(isMustDeliver("revgift_box_invoice")).toBe(true); // 꼭 가는 알림(INV-N6)
    for (const word of ["생일 선물함", "FC-7K3M9", "주문번호", "11월 20일"]) expect(b.text).not.toContain(word);
  });

  it("INV-N27 (실패경로): 결제 금액이 없거나 0 이하이거나, 결제 기한이 없으면 만들지 않는다", () => {
    for (const amountKrw of [null, 0, -100, 1.5]) expect(() => buildNotificationBody({ ...inputFor("revgift_box_invoice"), amountKrw })).toThrow(/결제 금액/);
    expect(() => buildNotificationBody({ ...inputFor("revgift_box_invoice"), dueAt: null })).toThrow(/결제 기한/);
  });

  it("INV-N19 (S19): 첫 결제 전액 취소 안내 — 선물 등록 링크, 취소·돌려받는 기간·다시 등록이라는 말뿐이고 금액은 없다", () => {
    const b = buildNotificationBody(inputFor("payment_canceled"));
    expect(new URL(b.link).pathname).toBe("/gifts/new");
    expect(b.subject).toBe("[팬꾹] 결제 취소 및 선물 재등록 안내");
    expect(b.text).toContain("결제 금액을 확인하지 못해 결제를 전액 취소했습니다.");
    expect(b.text).toContain("카드사에 따라 환불까지 며칠이 걸릴 수 있습니다.");
    expect(b.text).toContain("선물을 보내려면 다시 등록해 주세요.");
    expect(b.text).not.toMatch(/\d[\d,]*원/);
    expect(isMustDeliver("payment_canceled")).toBe(false); // 2026-12-11 부터 끌 수 있다(notification-preferences INV-NP2)
  });

  it("INV-N19 (S19): 차액 결제 전액 취소 안내 — 선물 상세 링크, 추가 결제를 다시 해 달라는 말", () => {
    const b = buildNotificationBody(inputFor("difference_canceled"));
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.text).toContain("결제 금액을 확인하지 못해 결제를 전액 취소했습니다.");
    expect(b.text).toContain("추가 결제를 다시 진행해 주세요.");
    expect(b.text).not.toContain("다시 등록");
    expect(b.text).not.toMatch(/\d[\d,]*원/);
    expect(isMustDeliver("difference_canceled")).toBe(false); // 2026-12-11 부터 끌 수 있다(notification-preferences INV-NP2)
  });

  it("INV-N17 (S17): 아직 안 온 상자 안내 — 선물 상세 링크, 택배비 뺀 금액을 먼저 돌려준다·늦게 오면 반송·7일 안에 안 오면 택배비도라는 말뿐이고 거절 종류·6자리는 없다", () => {
    const b = buildNotificationBody({
      ...inputFor("gift_pending_box"),
      // @ts-expect-error 본문 틀에는 받는 주소 칸이 없다
      addressCode: "K7M3XA",
    });
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.subject).toBe("[팬꾹] 미도착 상자의 환불·반송 안내");
    expect(b.text).toContain("아직 팬꾹에 도착하지 않은 상자가 있습니다");
    expect(b.text).toContain("택배비를 제외한 금액을 먼저 환불해 드립니다.");
    // 기한은 결제하고 30일(payment INV-M18 ③, 2026-10-21 기한 정리 — 그 전 「7일 안에」)
    expect(b.text).toContain("이미 보내신 상자는 도착하는 대로 반송해 드립니다.\n결제 후 30일 안에 도착하지 않으면 택배비도 환불해 드립니다.");
    expect(b.text).not.toContain("7일");
    expect(b.text.split("선물의 자세한 내용은 메일에")[0]).not.toContain("1:1 문의"); // 본문에는 없다 — 끝 줄의 1:1 문의 링크(2026-12-03)는 모든 메일에 같다
    for (const word of ["거절", "반려", "차단", "K7M3XA"]) expect(b.text).not.toContain(word);
    expect(b.text).not.toMatch(/[3479ACDEFHJKMNPRTWXY]{6}/);
  });

  it("INV-N17 ② (S2) · decline-block INV-D5: 직접·차단 거절 알림 — 화면(C2)과 같은 「선물 수령을 거절했습니다」와 결제 금액을 돌려준다는 말, 차단·크리에이터 닉네임·6자리는 없다", () => {
    const b = buildNotificationBody({
      ...inputFor("gift_undelivered"),
      // @ts-expect-error 본문 틀에는 차단 칸이 없다 — 차단 거절도 사유 값은 declined 다(DB 가 주문 상태로만 정한다)
      byBlock: true,
      creatorNickname: "별빛",
    });
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.subject).toBe("[팬꾹] 선물 수령 거절 안내");
    expect(b.text).toContain("크리에이터가 선물 수령을 거절했습니다.");
    expect(b.text).toContain("결제 금액은 환불해 드립니다.");
    for (const word of ["차단", "기간", "반려", "별빛", "true"]) expect([word, b.text.includes(word) || b.subject.includes(word)]).toEqual([word, false]);
    expect(b.text).not.toMatch(/[3479ACDEFHJKMNPRTWXY]{6}/);
  });

  it("INV-N17 ② (S2) · decline-block INV-D5: 7일 자동 반려 알림 — 「승인 기한이 지나 자동 반려되었습니다」와 결제 금액을 돌려준다는 말, 거절했다는 말은 없다", () => {
    const b = buildNotificationBody({ ...inputFor("gift_undelivered"), undeliveredReason: "expired" });
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.subject).toBe("[팬꾹] 선물 승인 기한 만료 안내");
    expect(b.text).toContain("승인 기한이 지나 보내신 선물이 자동으로 반려되었습니다.");
    expect(b.text).toContain("결제 금액은 환불해 드립니다.");
    for (const word of ["원하지", "차단", "거절"]) expect([word, b.text.includes(word)]).toEqual([word, false]);
  });

  it("INV-N17 ② (실패경로): 사유 값이 없는 거절 알림은 만들지 않는다 — 어느 문구인지 모르는 채 보내지 않는다", () => {
    expect(() => buildNotificationBody({ ...inputFor("gift_undelivered"), undeliveredReason: null })).toThrow();
  });

  it("INV-N1 · INV-N13: 크리에이터의 「확인할 선물」 알림 — 받을지 정해 달라는 말과 7일 뒤 반송, 상대 닉네임·검출 내용은 없다(2026-10-12 (2) D3 ②)", () => {
    const b = buildNotificationBody({
      ...inputFor("creator_check"),
      // @ts-expect-error 본문 틀에는 보낸 팬·검출 내용 칸이 없다
      senderNickname: "별빛",
      detected: "블루투스",
    });
    expect(new URL(b.link).pathname).toBe("/creator/actions");
    expect(b.subject).toBe("[팬꾹] 상자 수령 여부 선택 안내");
    expect(b.text).toContain("받을지 선택해야 하는 상자가 있습니다");
    expect(b.text).toContain("검수 완료 후 7일 이내에 선택하지 않으면 반송됩니다.");
    expect(b.text).not.toContain("수신 설정과 관계없이"); // 꼭 가는 알림이어도 메일 끝 줄은 같다(2026-12-03)
    for (const word of ["별빛", "블루투스", "RF", "추적", "전자"]) expect([word, b.text.includes(word) || b.subject.includes(word)]).toEqual([word, false]);
  });

  it("INV-N21 (S12): 코드 없이 온 상자 알림 — 「6자리 코드가 입력되지 않은 건 … 배송이 일시 보류」 두 줄(2026-12-05 사용자 문구)과 「상자 확인하기」 링크(선물 상세)뿐, 꼭 가는 알림", () => {
    const b = buildNotificationBody(inputFor("box_no_code"));
    expect(b.subject).toBe("[팬꾹] 배송 지연 안내 (주소 내 6자리 코드 누락)");
    expect(b.buttonLabel).toBe("상자 확인하기");
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    // 선물 상세의 「지금 할 일」 칸(송장번호 입력 — action-center INV-J13)
    expect(new URL(b.link).hash).toBe("#todo");
    const lines = b.text.split("\n");
    // 인사 · 큰 제목 · 문구 두 줄 · 버튼 이름과 링크 · 공통 꼬리말 — 정보 줄(주문번호)·도착일·기한 문장은 없다
    expect(lines.slice(0, 9)).toEqual(["안녕하세요, 하루님.", "", "배송이 일시 보류되었습니다", "", "팬꾹으로 발송된 상자 중 받는 사람 주소에 6자리 코드가 입력되지 않은 건이 확인되어 배송이 일시 보류되었습니다.", "신속한 처리를 위해 발송 정보를 확인해 주세요.", "", "상자 확인하기", b.link]);
    expect(b.text).not.toContain("수신 설정과 관계없이"); // 꼭 가는 알림이어도 메일 끝 줄은 같다(2026-12-03)
    expect(b.text).not.toContain("주문번호");
    for (const word of ["송장", "택배", "CJ", "도착한", "크리에이터"]) expect([word, b.text.includes(word)]).toEqual([word, false]);
  });

  it("INV-N1: 상자를 보낸 쪽·받는 쪽은 용어집 표기(보낸 사람·받는 사람)로 — 「보낸 분」「받는 분」은 어느 알림에도 없다", () => {
    for (const kind of SENDABLE) {
      const b = buildNotificationBody(inputFor(kind));
      const all = [b.subject, b.text, b.buttonLabel].join("\n");
      expect([kind, all.includes("보낸 분"), all.includes("받는 분")]).toEqual([kind, false, false]);
      expect([kind, b.text.includes("선물의 자세한 내용은 메일에 포함하지 않습니다.")]).toEqual([kind, !NOT_GIFT.includes(kind)]);
    }
  });

  it("INV-N6 (2026-12-03): 모든 메일이 같은 끝 줄 — 알림 설정 안내·링크 뒤에 1:1 문의가 마지막, 「꼭 가는 알림」 안내는 없다(이메일을 끄면 꼭 가는 알림도 메일로 가지 않는다)", () => {
    for (const kind of SENDABLE) {
      const lines = buildNotificationBody(inputFor(kind)).text.split("\n");
      expect([kind, lines.slice(-5)[0], lines.slice(-2)]).toEqual([kind, "이메일 알림은 계정 설정에서 변경할 수 있습니다.", ["궁금한 점은 1:1 문의로 남겨 주세요.", `${ORIGIN}/support/inquiry`]]);
      expect([kind, lines.join("\n").includes("수신 설정과 관계없이")]).toEqual([kind, false]);
    }
  });

  it("INV-N6: 알림 설정 링크는 받는 사람의 설정 자리 — 팬은 계정 설정(/me), 크리에이터는 알림 설정(/creator/account)", () => {
    const settingsOf = (t: string) => t.split("\n").slice(-4)[0];
    expect(settingsOf(buildNotificationBody(inputFor("shipped")).text)).toBe(`${ORIGIN}/me`);
    // 역조공 상자 도착은 보낸 크리에이터가 받는다
    expect(settingsOf(buildNotificationBody({ ...inputFor("box_arrived"), orderNo: "RG-7K3M9" }).text)).toBe(`${ORIGIN}/creator/account`);
    expect(settingsOf(buildNotificationBody(inputFor("approval_request")).text)).toBe(`${ORIGIN}/creator/account`);
    expect(settingsOf(buildNotificationBody({ ...inputFor("status_digest"), recipientIsCreator: true }).text)).toBe(`${ORIGIN}/creator/account`);
  });

  it("메일 틀(2026-12-03): 첫 줄은 「안녕하세요, 닉네임님.」과 빈 줄, 링크 위에는 버튼 이름 한 줄", () => {
    // HTML판: 버튼 이름·계정 설정·1:1 문의가 눌리는 링크이고, 주소는 글자로 드러나지 않는다(링크·그림 주소 속성만 있다)
    for (const kind of SENDABLE) {
      const b = buildNotificationBody(inputFor(kind));
      expect([kind, b.html.includes(`<a href="${b.link}"`) && b.html.includes(`>${b.buttonLabel}</a>`)]).toEqual([kind, true]);
      expect([kind, />계정 설정<\/a>/.test(b.html), />1:1 문의<\/a>/.test(b.html)]).toEqual([kind, true, true]);
      expect([kind, b.html.replace(/(href|src)="[^"]*"/g, "").includes("https://")]).toEqual([kind, false]);
    }
    for (const kind of SENDABLE) {
      const b = buildNotificationBody(inputFor(kind));
      const lines = b.text.split("\n");
      expect([kind, lines[0], lines[1]]).toEqual([kind, "안녕하세요, 하루님.", ""]);
      const at = lines.indexOf(b.link);
      expect([kind, lines[at - 1]]).toEqual([kind, b.buttonLabel]);
    }
  });


  it("INV-C8: 역조공 상자 도착 알림은 보낸 크리에이터의 「보낸 역조공」 화면으로 잇는다", () => {
    const b = buildNotificationBody({ ...inputFor("box_arrived"), orderNo: "RG-7K3M9" });
    expect(new URL(b.link).pathname).toBe("/creator/revgifts");
  });

  it("INV-C2 (S2b): 상자 도착 알림 본문에 팬꾹 주소 6자리·사무실 주소가 없다 — 틀에 그 칸이 없다", () => {
    const b = buildNotificationBody({
      ...inputFor("box_arrived"),
      // @ts-expect-error 본문 틀에는 받는 주소 칸이 없다
      addressCode: "K7M3XA",
    });
    const all = [b.subject, b.text, b.buttonLabel, b.link].join(" ");
    expect(all).not.toContain("K7M3XA");
    expect(all).not.toMatch(/[3479ACDEFHJKMNPRTWXY]{6}/);
    expect(all).not.toMatch(/강남구|검수센터/);
  });

  it("INV-N9 (실패경로): 주문번호 꼴이 아닌 값은 경로에 넣지 않는다 — 경로를 바꾸는 글자로 다른 화면을 가리키게 할 수 없다", () => {
    for (const orderNo of ["../admin", "FC-1?x=1", "FC-1#a", "fc 1", "", `FC-${"A".repeat(38)}`]) {
      expect(() => buildNotificationBody({ ...inputFor("arrived"), orderNo })).toThrow(/주문번호/);
    }
    // 길이 한도는 메일 정보 줄 한도와 같다 — 한도 안은 만들고, 한 글자 넘으면 주문번호 검사에서 멈춘다(정보 줄까지 가서 다른 이유로 던지지 않는다)
    const fit = `FC-${"A".repeat(FACT_VALUE_MAX - 3)}`;
    expect(buildNotificationBody({ ...inputFor("arrived"), orderNo: fit }).text).toContain(`주문번호: ${fit}`);
    expect(() => buildNotificationBody({ ...inputFor("arrived"), orderNo: `${fit}A` })).toThrow(/주문번호 형식/);
  });

  it("INV-N9 (실패경로): 사이트 주소가 경로 없는 주소가 아니면 만들지 않는다", () => {
    for (const appOrigin of ["https://fankkuk.example.com/evil", "fankkuk", "javascript:alert(1)", "ftp://fankkuk.example.com"]) {
      expect(() => buildNotificationBody({ ...inputFor("arrived"), appOrigin })).toThrow(/사이트 주소/);
    }
  });
});

describe("받았어요·답장 알림 (gift-reply INV-G5)", () => {
  it("INV-G5 S5: gift_reply 는 「답장이 도착했습니다」, gift_received 는 「크리에이터가 선물을 받았다고 확인했습니다」 — 선물 상세로 잇는다", () => {
    const reply = buildNotificationBody(inputFor("gift_reply"));
    expect(reply.subject).toBe("[팬꾹] 선물 답장 안내");
    expect(reply.text).toContain("답장이 도착했습니다");
    expect(reply.link).toBe(`${ORIGIN}/gifts/FC-7K3M9`);
    const received = buildNotificationBody(inputFor("gift_received"));
    expect(received.subject).toBe("[팬꾹] 선물 수령 확인 안내");
    expect(received.text).not.toContain("답장");
    expect(received.link).toBe(`${ORIGIN}/gifts/FC-7K3M9`);
  });

  it("INV-N1 · INV-G5: 답장 도착은 답장한 크리에이터 이름을 적는다(2026-11-04) — 받았다고 확인됐어요에는 넣지 않는다", () => {
    const reply = buildNotificationBody({ ...inputFor("gift_reply"), senderName: "모모" });
    expect(reply.text.split("\n").slice(0, 3)).toEqual(["안녕하세요, 하루님.", "", "모모님이 하루님의 선물에 답장을 보냈습니다"]);
    const received = buildNotificationBody({ ...inputFor("gift_received"), senderName: "모모" });
    expect(received.text).not.toContain("모모");
  });

  it("INV-N1 (실패경로): 답장한 크리에이터 이름이 비면 이름 없는 문장 — 빈 이름(「님이」)을 쓰지 않는다", () => {
    for (const senderName of [null, "", "  "]) {
      const b = buildNotificationBody({ ...inputFor("gift_reply"), senderName });
      expect(b.text.split("\n")[2]).toBe("보내신 선물에 답장이 도착했습니다");
    }
  });

  it("INV-G5 (실패경로): 답장 내용을 넘겨도 본문에 섞이지 않는다 — 틀에 그 칸이 없다", () => {
    for (const kind of ["gift_reply", "gift_received"] as const) {
      const b = buildNotificationBody({
        ...inputFor(kind),
        // @ts-expect-error 본문 틀에는 크리에이터 이름·답장 칸이 없다
        creatorName: "하루시험",
        replyLine: "손편지 읽고 울컥했어요",
      });
      expect([b.subject, b.text, b.buttonLabel, b.link].join("\n")).not.toMatch(/하루시험|손편지|울컥/);
    }
  });
});

describe("역조공 받기 알림 (INV-N20 · reverse-gift INV-R12)", () => {
  const offer = (round: 1 | 2, senderName: string | null = "모모"): NotificationBodyInput => ({
    ...inputFor("revgift_offer"),
    orderNo: "RG-7K3M90",
    round,
    senderName,
  });

  it("INV-N20 (S20): 본문은 보낸 크리에이터 이름과 그 몫 선물 상세 링크뿐 — 주문번호 줄·상자 크기·금액이 없다, 꺼도 간다", () => {
    const b = buildNotificationBody(offer(1));
    // 선물 상세 하나(action-center INV-J12)의 「지금 할 일」 칸이 펼쳐진 채(INV-J13 S13b)
    expect(new URL(b.link).pathname).toBe("/gifts/RG-7K3M90");
    expect(new URL(b.link).hash).toBe("#todo");
    expect(b.subject).toContain("모모");
    expect(b.text).toContain("모모님");
    expect(b.text).not.toContain("주문번호");
    expect(b.text).not.toMatch(/소형|중형|대형|\d{1,3},\d{3}/);
    expect(b.text).not.toContain("수신 설정과 관계없이"); // 꼭 가는 알림이어도 메일 끝 줄은 같다(2026-12-03)
  });

  it("INV-N20 (S20b): 72시간 재알림은 제목이 다르다", () => {
    expect(buildNotificationBody(offer(2)).subject).not.toBe(buildNotificationBody(offer(1)).subject);
  });

  it("INV-N20 (실패경로): 보낸 크리에이터 이름이 없으면 만들지 않는다 — 누가 보냈는지 모르면 받을지 정할 수 없다", () => {
    expect(() => buildNotificationBody(offer(1, null))).toThrow();
    expect(() => buildNotificationBody(offer(1, "  "))).toThrow();
  });

  it("INV-N1 (실패경로): 이름을 쓰는 네 종류 말고는 보낸 사람 이름을 넘겨도 본문에 섞이지 않는다", () => {
    const named: readonly string[] = ["revgift_offer", "approval_request", "approval_reminder", "gift_reply", "gift_approved"];
    for (const kind of SENDABLE.filter((k) => !named.includes(k))) {
      const b = buildNotificationBody({ ...inputFor(kind), senderName: "모모" });
      expect([kind, [b.subject, b.text].join("\n").includes("모모")]).toEqual([kind, false]);
    }
  });
});

describe("팬꾹 주소 없이 보낸 상자 알림 — 크리에이터 (INV-N21 · 카드 d96 ③)", () => {
  it("INV-N21: 몫 번호(RG-)를 가리키는 줄은 보낸 역조공 화면의 「내 상자 찾기」로 잇고, 본문은 같은 두 줄뿐", () => {
    const b = buildNotificationBody({ ...inputFor("box_no_code"), orderNo: "RG-7K3M90" });
    expect(new URL(b.link).pathname).toBe("/creator/revgifts");
    expect(b.buttonLabel).toBe("내 상자 찾기");
    expect(b.text.split("\n").slice(0, 7)).toEqual(["안녕하세요, 하루님.", "", "배송이 일시 보류되었습니다", "", "팬꾹으로 발송된 상자 중 받는 사람 주소에 6자리 코드가 입력되지 않은 건이 확인되어 배송이 일시 보류되었습니다.", "신속한 처리를 위해 발송 정보를 확인해 주세요.", ""]);
    expect(b.text).not.toContain("RG-7K3M90");
    expect(b.text).not.toContain("수신 설정과 관계없이"); // 꼭 가는 알림이어도 메일 끝 줄은 같다(2026-12-03)
  });

  it("INV-N21 (실패경로): 팬 선물 주문이면 지금처럼 선물 상세의 「상자 확인하기」로", () => {
    const b = buildNotificationBody(inputFor("box_no_code"));
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.buttonLabel).toBe("상자 확인하기");
  });
});

describe("반송 주소 알림 (INV-N22)", () => {
  it("INV-N22 (S22): 팬 선물이면 선물 상세로, 역조공 몫(RG-)이면 크리에이터 처리할 일로 잇고 꼭 가는 알림 — 반송 이유·주소·크리에이터 이름 칸이 없다", () => {
    const gift = buildNotificationBody(inputFor("return_address"));
    expect(new URL(gift.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(gift.subject).toBe("[팬꾹] 반송 주소 확인 요청");
    expect(gift.text).toContain("반송할 상자가 있습니다");
    expect(gift.text).toContain("상자를 돌려받을 주소를 확인해 주세요.\n30일 안에 확인하지 않으면 상자가 처분됩니다.");
    expect(gift.buttonLabel).toBe("반송 주소 확인하기");
    expect(gift.text).not.toContain("수신 설정과 관계없이");
    for (const word of ["return_address", "dispose_due", "반송지", "폐기"]) expect(gift.text + gift.subject + gift.buttonLabel).not.toContain(word);
    // 보낸 역조공 반송 주소는 크리에이터 처리할 일의 줄에서 확인한다(action-center INV-J5)
    const share = buildNotificationBody({ ...inputFor("return_address"), orderNo: "RG-7K3M90" });
    expect(new URL(share.link).pathname).toBe("/creator/actions");
    // 다른 종류의 값(보낸 크리에이터 이름·자동 반려 시각)을 넘겨도 섞이지 않는다
    const mixed = buildNotificationBody({ ...inputFor("return_address"), senderName: "모모", waitingCount: 5 });
    expect(mixed.text).not.toContain("모모");
    expect(mixed.text).not.toContain("5건");
  });

  it("INV-N22 (S22): 재알림은 처분 예정 날짜(반송 대기 + 30일)를 서울 시간으로 적는다 — 첫 알림에는 날짜가 없다", () => {
    const b = buildNotificationBody(inputFor("return_address_reminder"));
    expect(b.subject).toBe("[팬꾹] 반송 주소 확인 기한 안내");
    expect(b.text).toContain("상자를 돌려받을 주소가 아직 확인되지 않았습니다");
    expect(b.text).toContain("11월 16일까지 확인하지 않으면 상자가 처분됩니다.");
    expect(b.text).not.toContain("dispose_due");
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    const first = buildNotificationBody({ ...inputFor("return_address"), disposeDueAt: "2026-11-16T03:00:00Z" });
    expect(first.text).not.toContain("11월 16일");
  });

  it("INV-N22 (S22): 7·14일 재알림은 같은 본문, 25일 차례는 「5일 뒤 상자가 처분됩니다」와 같은 날짜·링크", () => {
    const first = buildNotificationBody(inputFor("return_address_reminder", 1));
    expect(buildNotificationBody(inputFor("return_address_reminder", 2)).text).toBe(first.text);
    const last = buildNotificationBody(inputFor("return_address_reminder", 3));
    expect(last.subject).toBe("[팬꾹] 상자 처분 예정 안내");
    expect(last.text).toContain("5일 뒤 상자가 처분됩니다");
    expect(last.text).toContain("11월 16일까지 확인하지 않으면 상자가 처분됩니다.");
    expect(last.text).not.toContain("아직 확인되지 않았습니다");
    expect(new URL(last.link).pathname).toBe("/gifts/FC-7K3M9");
  });

  it("INV-N13·N18: 추적 장치 발견·확인할 선물·추가 결제의 재알림(차례 2)은 첫 알림과 같은 본문이다", () => {
    for (const kind of ["hold", "creator_check", "difference_due"] as const) {
      const one = buildNotificationBody(inputFor(kind, 1));
      const two = buildNotificationBody(inputFor(kind, 2));
      expect([kind, two.subject, two.text, two.link]).toEqual([kind, one.subject, one.text, one.link]);
    }
  });

  it("INV-N22 (실패경로): 처분 예정 시각이 없는 재알림은 만들지 않는다 — 날짜 없는 재알림을 보내지 않는다", () => {
    expect(() => buildNotificationBody({ ...inputFor("return_address_reminder"), disposeDueAt: null })).toThrow();
  });
});

describe("2026-12-09 새 알림 넷 (INV-N23~N26)", () => {
  it("INV-N23 (S23): 결제 완료 — 상자 보내는 방법 안내: 상자 보낼 기한(DB 값)·주문번호·선물 상세 링크([받는 주소 확인하기]), 금액·크리에이터 이름은 없고 끌 수 없는 알림", () => {
    const b = buildNotificationBody({ ...inputFor("payment_done"), dueAt: "2026-12-11T03:00:00Z" });
    expect(b.subject).toBe("[팬꾹] 결제 완료 및 상자 보내는 방법 안내");
    expect(b.text.split("\n").slice(0, 3)).toEqual(["안녕하세요, 하루님.", "", "선물 보내기 결제가 완료되었습니다"]);
    expect(b.text).toContain("이제 선물 상자를 팬꾹 사무실로 보내 주세요.");
    expect(b.text).toContain("상자 보낼 기한: 12월 11일");
    expect(b.text).toContain("상자 보낼 기한까지 팬꾹에 도착하지 않은 상자는 접수가 종료되고, 그 상자의 결제 금액은 환불됩니다.");
    expect(b.text).toContain("주문번호: FC-7K3M9");
    expect(b.buttonLabel).toBe("받는 주소 확인하기");
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    expect(b.text).not.toMatch(/\d[\d,]*원/);
    expect(isMustDeliver("payment_done")).toBe(true);
  });

  it("INV-N23 · inbound-address-code INV-C2 (실패경로): 결제 완료 본문에 받는 주소·6자리가 들어갈 칸이 없다 — 기한이 없는 옛 줄은 「결제 후 30일」로 쓴다", () => {
    const b = buildNotificationBody(inputFor("payment_done"));
    expect(b.text).not.toContain("상자 보낼 기한:");
    expect(b.text).toContain("결제 후 30일이 지나도 팬꾹에 도착하지 않은 상자는 접수가 종료되고");
    expect(b.text).not.toMatch(/\b[A-Z0-9]{6}\b(?!-)/);
  });

  it("INV-N24 (S24): 승인함 — 승인한 크리에이터의 공개 이름이 큰 제목에 들어가고, 주문번호·선물 보기 링크, 꼭 가는 알림", () => {
    const b = buildNotificationBody(inputFor("gift_approved"));
    expect(b.subject).toBe("[팬꾹] 선물 승인 안내");
    expect(b.text.split("\n")[2]).toBe("모모님이 선물을 승인했습니다");
    expect(b.text).toContain("주문번호: FC-7K3M9");
    expect(b.buttonLabel).toBe("선물 보기");
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    // 미리보기 한 줄에는 사람 이름을 넣지 않는다
    expect(b.html).not.toMatch(/display:none[^>]*>[^<]*모모/);
    expect(isMustDeliver("gift_approved")).toBe(false); // 2026-12-11 부터 끌 수 있다(notification-preferences INV-NP2)
  });

  it("INV-N24 (실패경로): 승인한 크리에이터 이름이 비면 만들지 않는다 — 누가 승인했는지가 이 알림의 내용이다", () => {
    for (const senderName of [null, "", "  "]) expect(() => buildNotificationBody({ ...inputFor("gift_approved"), senderName })).toThrow(/이름/);
  });

  it("INV-N25 (S25): 문의 답변 — 고객센터 「내 문의」 링크와 「로그인 후 확인」뿐, 주문번호·문의·답변 내용 칸이 없고 꼭 가는 알림. 크리에이터가 받으면 크리에이터 설정 링크", () => {
    const b = buildNotificationBody({
      ...inputFor("inquiry_reply"),
      // @ts-expect-error 본문 틀에는 문의·답변 내용 칸이 없다
      inquiryTitle: "환불 문의",
      answer: "환불해 드렸습니다",
    });
    expect(b.subject).toBe("[팬꾹] 문의 답변 안내");
    expect(b.text.split("\n").slice(0, 5)).toEqual(["안녕하세요, 하루님.", "", "1:1 문의에 답변이 등록되었습니다", "", "답변은 로그인 후 확인해 주세요."]);
    expect([b.subject, b.text, b.html].join("\n")).not.toMatch(/환불 문의|환불해 드렸습니다|FC-7K3M9/);
    expect(b.buttonLabel).toBe("답변 보기");
    expect(b.link).toBe(`${ORIGIN}/support/inquiry`);
    expect(isMustDeliver("inquiry_reply")).toBe(true);
    const creator = buildNotificationBody({ ...inputFor("inquiry_reply"), recipientIsCreator: true });
    expect(creator.text.split("\n").slice(-4)[0]).toBe(`${ORIGIN}/creator/account`);
    expect(b.text.split("\n").slice(-4)[0]).toBe(`${ORIGIN}/me`);
  });

  it("INV-N26 (S26): 채널 인증 안내 — 닉네임 인사와 채널 인증 화면 링크뿐, 주문번호 없음, 꼭 가는 알림이 아니다(이메일 칸을 따른다)", () => {
    const b = buildNotificationBody(inputFor("channel_verify"));
    expect(b.subject).toBe("[팬꾹] 채널 인증 안내");
    expect(b.text.split("\n").slice(0, 3)).toEqual(["안녕하세요, 하루님.", "", "본인 채널 인증을 마쳐 주세요"]);
    expect(b.text).toContain("채널 소개에 팬꾹 링크를 올린 뒤 아래 버튼에서 인증을 요청해 주세요.");
    expect(b.buttonLabel).toBe("채널 인증하기");
    expect(b.link).toBe(`${ORIGIN}/creator/profile?tab=channel#verify`);
    expect(b.text.split("\n").slice(-4)[0]).toBe(`${ORIGIN}/creator/account`);
    expect(isMustDeliver("channel_verify")).toBe(true); // 항상 가는 알림(2026-12-11, INV-NP2 ③)
  });

  it("INV-N26 (실패경로): 주문번호를 넘겨도 채널 인증 안내·문의 답변에는 들어가지 않는다", () => {
    for (const kind of ["channel_verify", "inquiry_reply"] as const) {
      const b = buildNotificationBody({ ...inputFor(kind), orderNo: "FC-ABCDE" });
      expect([kind, [b.subject, b.text, b.link].join("\n").includes("FC-ABCDE")]).toEqual([kind, false]);
    }
  });
});

describe("출고 알림 — 발송 묶음 (notification-batching INV-NB6 ③ · notifications INV-N3, 2026-12-10)", () => {
  it("INV-NB6 ③ (S6b): 팬 선물 — 「보내신 선물 3상자 중 2상자가 출고되었습니다」와 주문번호, 링크는 그 선물 상세", () => {
    const b = buildNotificationBody(inputFor("shipped"));
    expect(b.text).toContain("보내신 선물 3상자 중 2상자가 출고되었습니다");
    expect(b.text).toContain("택배사에 인계되면 배송이 시작됩니다.");
    expect(b.text).toContain("주문번호: FC-7K3M9");
    expect(new URL(b.link).pathname).toBe("/gifts/FC-7K3M9");
    // 두 수는 DB 가 정한 값 그대로 — 다른 값이면 문장도 바뀐다
    expect(buildNotificationBody({ ...inputFor("shipped"), boxCount: 1, totalBoxCount: 2 }).text).toContain("보내신 선물 2상자 중 1상자가 출고되었습니다");
  });

  it("INV-NB6 · INV-N3 (S6e): 역조공 출고(주문번호 없는 줄) — 같은 개수 문장, 주문번호 줄 없이 보낸 역조공 화면으로, 끝 줄은 크리에이터 설정", () => {
    const b = buildNotificationBody({ ...inputFor("shipped"), orderNo: null, recipientIsCreator: true, boxCount: 2, totalBoxCount: 2 });
    expect(b.text).toContain("보내신 선물 2상자 중 2상자가 출고되었습니다");
    expect(b.text).not.toContain("주문번호");
    expect(new URL(b.link).pathname).toBe("/creator/revgifts");
    expect(b.text).toContain(`${ORIGIN}/creator/account`);
    expect(b.text).not.toContain(`${ORIGIN}/me\n`);
  });

  it("INV-NB6 ③ (실패경로): 두 수가 비었거나 이번 묶음이 전체보다 크면 개수 문장을 만들지 않는다 — 역조공은 보내지 않고, 팬 선물의 옛 줄은 개수 없는 문장", () => {
    for (const [boxCount, totalBoxCount] of [[null, null], [0, 3], [4, 3], [2, null], [1.5, 3]] as const) {
      expect(() => buildNotificationBody({ ...inputFor("shipped"), orderNo: null, boxCount, totalBoxCount })).toThrow(/상자 수/);
      const legacy = buildNotificationBody({ ...inputFor("shipped"), boxCount, totalBoxCount });
      expect(legacy.text).toContain("보내신 선물의 출고 처리가 완료되었습니다");
      expect(legacy.text).not.toMatch(/\d상자/);
    }
  });
});
