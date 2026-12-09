import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isMustDeliver, isRetiredKind, MUST_DELIVER_KINDS, mustDeliverLabels, NOTIFICATION_KINDS, NOTIFICATION_POLICY, RETIRED_KINDS } from "./delivery-policy";

// 꼭 가는 알림 (notifications INV-N6 S6f, 2026-10-12 문제집 D7). 조치가 필요하거나 돈·상자가 걸린 알림은 끌 수 없다.
// 정본은 스펙의 「알림 종류와 끌 수 있는지」 표다 — 표와 이 목록이 다르면 여기서 빨간불이 난다.

// 시험은 프로젝트 폴더에서 돈다(jsdom 환경이라 import.meta.url 이 파일 주소가 아니다)
const SPEC = join(process.cwd(), "docs/specs/notifications.md");

/** 스펙 표의 줄에서 (종류 코드, 끌 수 없나)를 꺼낸다 */
function specTable(): Map<string, boolean> {
  const text = readFileSync(SPEC, "utf8");
  const start = text.indexOf("## 알림 종류와 끌 수 있는지");
  const end = text.indexOf("\n## ", start + 1);
  expect(start).toBeGreaterThan(0);
  const rows = new Map<string, boolean>();
  for (const line of text.slice(start, end).split("\n")) {
    const m = /^\| .*\(([a-z_]+)\) \| [^|]+ \| (끌 수 없음|끌 수 있음) \|/.exec(line);
    if (m) rows.set(m[1]!, m[2] === "끌 수 없음");
    // 역조공 받기 줄은 스펙 표에 「(코드 이름은 구현 때)」로 적혀 있다(INV-N20) — 구현한 코드 이름(revgift_offer)으로 읽는다. 표의 코드 칸을 채우면 이 두 줄은 지운다
    const pending = /^\| 역조공 받기 — 재알림 포함 \(코드 이름은 구현 때\) \| [^|]+ \| (끌 수 없음|끌 수 있음) \|/.exec(line);
    if (pending) rows.set("revgift_offer", pending[1] === "끌 수 없음");
  }
  return rows;
}

describe("꼭 가는 알림 목록 (INV-N6)", () => {
  it("INV-N6 (S6f): 앱의 종류별 판정이 스펙 표와 같다 — 종류 수도 같다(2026-12-09 없앤 종류는 표 대신 「없앤 종류」 줄에 있다)", () => {
    const table = specTable();
    const live = NOTIFICATION_KINDS.filter((k) => !isRetiredKind(k));
    expect(table.size).toBe(live.length);
    for (const kind of live) expect([kind, NOTIFICATION_POLICY[kind].mustDeliver]).toEqual([kind, table.get(kind)]);
    const text = readFileSync(SPEC, "utf8");
    const retiredLine = text.split(/\r?\n/).find((l) => l.startsWith("2026-12-09 없앤 종류:")) ?? "";
    for (const kind of RETIRED_KINDS) expect([kind, retiredLine.includes(`(${kind}`)]).toEqual([kind, true]);
  });

  it("INV-N6 · INV-N21 · INV-N20 · INV-N22 · INV-NB2 · INV-N23 · INV-N24 · INV-N25: 끌 수 없는 알림은 열여덟 — 승인 요청·승인 재알림·추적 장치 발견·확인할 선물·돌려보낼 상자·안 온 상자 둘·거절 알림·추가 결제·결제 취소 둘·코드 없이 온 상자·역조공 받기·반송 주소 확인과 그 재알림·결제 완료·승인함·문의 답변", () => {
    expect([...MUST_DELIVER_KINDS].sort()).toEqual(
      [
        "approval_request",
        "approval_reminder",
        "hold",
        "creator_check",
        "hold_fan",
        "box_missing",
        "gift_pending_box",
        "gift_undelivered",
        "difference_due",
        "payment_canceled",
        "difference_canceled",
        "box_no_code",
        "revgift_offer",
        "return_address",
        "return_address_reminder",
        "payment_done",
        "gift_approved",
        "inquiry_reply",
      ].sort(),
    );
  });

  it("INV-N6 · INV-NB5 · INV-N26 (실패경로): 진행·소식 알림과 하루 묶음, 채널 인증 안내는 끌 수 있다", () => {
    for (const kind of ["arrived", "inspected", "shipped", "in_transit", "delivered", "box_arrived", "gift_reply", "gift_received", "status_digest", "channel_verify"] as const) {
      expect([kind, isMustDeliver(kind)]).toEqual([kind, false]);
    }
    expect(isMustDeliver("no_such_kind")).toBe(false);
  });

  it("INV-N6 · N13 · N22: 설정 화면의 안내 목록 — 팬은 팬이 받는 끌 수 없는 알림, 크리에이터는 승인 요청·추적 장치 발견·확인할 선물에 반송 주소 확인(보낸 역조공·보낸 팬 선물의 반송)", () => {
    // 반송 주소 확인과 재알림은 받는 사람에게 같은 일이라 「반송 주소 확인」 한 이름이다(용어집 return_address 행) — 같은 이름은 한 번만 보인다
    const fan = mustDeliverLabels("fan");
    expect(fan).toEqual([
      "반송할 상자",
      "미도착 상자",
      "전달되지 않은 선물",
      "추가 결제 요청",
      "결제 취소",
      "추가 결제 취소",
      "팬꾹 주소 없이 보낸 상자",
      "크리에이터가 보낸 선물 수락 요청",
      "반송 주소 확인",
      "결제 완료",
      "선물 승인",
      "1:1 문의 답변",
    ]);
    // 받는 주소 없이 보낸 상자는 크리에이터도 받는다(INV-N21 — 보낸 역조공 몫), 문의 답변은 문의를 남긴 계정(INV-N25)
    expect(mustDeliverLabels("creator")).toEqual(["승인 요청", "추적 장치 발견", "선물 수령 여부 확인", "팬꾹 주소 없이 보낸 상자", "반송 주소 확인", "1:1 문의 답변"]);
  });

  it("INV-N6: 설정 화면 이름이 운영자 화면·스펙 표와 같다 — 추가 결제 취소는 「추가 결제 취소」", () => {
    expect(NOTIFICATION_POLICY.difference_canceled.label).toBe("추가 결제 취소");
    expect(NOTIFICATION_POLICY.payment_canceled.label).toBe("결제 취소");
  });
});
