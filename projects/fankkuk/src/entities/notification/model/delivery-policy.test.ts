import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isMustDeliver, isRetiredKind, MUST_DELIVER_KINDS, mustDeliverLabels, NOTIFICATION_KINDS, NOTIFICATION_POLICY, RETIRED_KINDS } from "./delivery-policy";

// 꼭 가는 알림 (notifications INV-N6 S6f, 2026-10-12 문제집 D7). 조치가 필요하거나 돈·상자가 걸린 알림은 끌 수 없다.
// 정본은 스펙의 「알림 종류와 끌 수 있는지」 표다 — 표와 이 목록이 다르면 여기서 빨간불이 난다.

// 시험은 프로젝트 폴더에서 돈다(jsdom 환경이라 import.meta.url 이 파일 주소가 아니다)
const SPEC = join(process.cwd(), "docs/specs/notifications.md");

/** 스펙 표의 줄에서 (종류 코드, 끌 수 있나 칸 값)을 꺼낸다 — 끌 수 없음 · 끌 수 있음 · 항상 */
function specTable(): Map<string, string> {
  const text = readFileSync(SPEC, "utf8");
  const start = text.indexOf("## 알림 종류와 끌 수 있는지");
  const end = text.indexOf("\n## ", start + 1);
  expect(start).toBeGreaterThan(0);
  const rows = new Map<string, string>();
  for (const line of text.slice(start, end).split("\n")) {
    const m = /^\| .*\(([a-z_]+)\) \| [^|]+ \| (끌 수 없음|끌 수 있음|항상) \|/.exec(line);
    if (m) rows.set(m[1]!, m[2]!);
  }
  return rows;
}

/** 앱 목록의 값을 표 칸 이름으로 */
function columnOf(kind: (typeof NOTIFICATION_KINDS)[number]): string {
  const p = NOTIFICATION_POLICY[kind];
  return p.always ? "항상" : p.offable ? "끌 수 있음" : "끌 수 없음";
}

const LOCKED = ["approval_request", "approval_reminder", "status_digest", "creator_check", "difference_due", "return_address", "return_address_reminder", "revgift_offer", "box_missing", "payment_done", "revgift_box_invoice"];

describe("알림 종류와 끌 수 있는지 (notification-preferences INV-NP2, notifications INV-N6)", () => {
  it("INV-NP2 · INV-N6 (S6f): 앱의 종류별 판정이 스펙 표와 같다 — 종류 수도 같다(2026-12-09 없앤 종류는 표 대신 「없앤 종류」 줄에 있다)", () => {
    const table = specTable();
    const live = NOTIFICATION_KINDS.filter((k) => !isRetiredKind(k));
    expect(table.size).toBe(live.length);
    for (const kind of live) expect([kind, columnOf(kind)]).toEqual([kind, table.get(kind)]);
    const text = readFileSync(SPEC, "utf8");
    const retiredLine = text.split(/\r?\n/).find((l) => l.startsWith("2026-12-09 없앤 종류:")) ?? "";
    for (const kind of RETIRED_KINDS) expect([kind, retiredLine.includes(`(${kind}`)]).toEqual([kind, true]);
  });

  it("INV-NP2 · INV-N27: 끌 수 없는 알림은 화면의 여덟 줄(종류 코드 열) — 승인 요청(재알림·한 번에 받기 묶음)·받을지 정하기·추가 결제 요청·반송 주소 확인(재알림)·선물 수락 요청·상자 미도착·결제 완료·선물함 결제 요청", () => {
    const locked = NOTIFICATION_KINDS.filter((k) => !NOTIFICATION_POLICY[k].offable && !NOTIFICATION_POLICY[k].always);
    expect([...locked].sort()).toEqual([...LOCKED].sort());
    expect(new Set(locked.map((k) => NOTIFICATION_POLICY[k].itemKey)).size).toBe(8);
    // 꼭 가는 알림(설정으로 막을 수 없음) = 끌 수 없음 + 항상
    expect([...MUST_DELIVER_KINDS].sort()).toEqual([...LOCKED, "inquiry_reply", "channel_verify"].sort());
  });

  it("INV-NP2 (실패경로): 2026-12-11 끌 수 있게 된 종류와 진행·소식 알림은 끌 수 있다 — 모르는 종류는 꼭 가는 알림이 아니다", () => {
    for (const kind of ["gift_approved", "hold", "hold_fan", "box_no_code", "gift_pending_box", "gift_undelivered", "payment_canceled", "difference_canceled", "shipped", "gift_reply"] as const) {
      expect([kind, isMustDeliver(kind), NOTIFICATION_POLICY[kind].offable]).toEqual([kind, false, true]);
    }
    expect(isMustDeliver("no_such_kind")).toBe(false);
  });

  it("INV-NP2 ③: 항상 가는 알림(1:1 문의 답변·채널 인증 안내)은 묶음·스위치가 없다", () => {
    for (const kind of ["inquiry_reply", "channel_verify"] as const) {
      const p = NOTIFICATION_POLICY[kind];
      expect([kind, p.always, p.category, p.itemKey]).toEqual([kind, true, null, null]);
    }
  });

  it("INV-NP4: 설정 화면의 끌 수 없는 알림 이름 — 받는 쪽마다, 같은 이름은 한 번(항상 가는 알림은 따로 안내한다)", () => {
    expect(mustDeliverLabels("fan")).toEqual(["미도착 상자", "추가 결제 요청", "크리에이터가 보낸 선물 수락 요청", "반송 주소 확인", "결제 완료"]);
    expect(mustDeliverLabels("creator")).toEqual(["승인 요청", "선물 수령 여부 확인", "반송 주소 확인", "선물함 결제 요청"]);
  });
});
