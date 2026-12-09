import { afterEach, describe, expect, it } from "vitest";
import { dispatchNotifications, type DispatchDeps } from "@/features/notification-dispatch/model/dispatch-notifications";
import type { ChannelMessage, NotificationChannel } from "@/features/notification-dispatch/api/channels";
import { adminClient, deleteTestOrders, psql, settleSeedReminders, signedInClient, testPhoneKeys } from "./helpers";
import { approve, deleteTestUnmatched, paidGift } from "./office-helpers";
import { PHONE_IN_TEXT } from "./pii-shape";
import { labeled, measure, paidOrder } from "./difference-helpers";

// 보내는 일꾼 — 실제 DB 함수와 맞물려 (notifications INV-N3·N5·N6·N8·N10).
// 통로는 보낸 것을 모으는 가짜로 바꿔 끼운다. 연락처를 읽는 함수(manual/0011)가 적용된 로컬 DB 에서 돈다.
// 「manual/0016 뒤」가 붙은 시험은 꼭 가는 알림을 넓힌 연락처 함수(2026-10-12, 사람이 적용)가 있어야 통과한다.
// 시드 주문은 건드리지 않는다 — 새 시험 주문만 쓰고, 시드 대기 요청에 생기는 재알림 줄은 정리 단계가 지운다.

const OUTBOX = "public.notification_outbox";
const TEMPLATES = "public.notification_kakao_templates";

afterEach(() => {
  deleteTestOrders();
  deleteTestUnmatched();
  psql(`delete from ${OUTBOX}`);
  psql(`delete from ${TEMPLATES}`);
});

type Capture = NotificationChannel & { sent: ChannelMessage[] };

function capture(fake: boolean, delayMs = 0): Capture {
  const sent: ChannelMessage[] = [];
  return {
    sent,
    fake,
    async send(m) {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      sent.push(m);
      return { providerMessageId: null };
    },
    lookup: null,
  };
}

function depsWith(email: Capture, kakao: Capture | null = null): DispatchDeps {
  return { admin: adminClient(), phoneKeys: testPhoneKeys, appOrigin: "http://127.0.0.1:3311", chooseChannels: () => ({ email, kakao }) };
}

/** 별빛 몫 출고 줄(끌 수 있는 알림)을 통로마다 넣는다 — 2026-12-09 입고 알림을 꺼서, 끌 수 있는 팬 몫 줄이 필요한 시험이 쓴다 */
function fanShippedRows(orderId: string, channels: readonly ("email" | "kakao")[]): void {
  for (const ch of channels) {
    psql(`insert into ${OUTBOX} (kind, order_id, round, account_id, channel, event_at) select 'shipped', '${orderId}', 1, id, '${ch}', now() from public.profiles where login_id = 'byeolbit_fan'`);
  }
}

function statusOf(orderId: string, kind: string, channel = "email", round = 1): string {
  return psql(`select status from ${OUTBOX} where order_id = '${orderId}' and kind = '${kind}' and channel = '${channel}' and round = ${round}`);
}

function idOf(orderId: string, kind: string, channel = "email", round = 1): string {
  return psql(`select id from ${OUTBOX} where order_id = '${orderId}' and kind = '${kind}' and channel = '${channel}' and round = ${round}`);
}

describe("보내는 일꾼 — DB 와 함께 (manual/0011 뒤)", () => {
  it("INV-N3·N5 · INV-NB3: 결제 완료로 생긴 승인 요청 줄을 하루의 확인된 이메일로 한 번 보내고 보냄으로 끝낸다 — 주문번호 없이 보낸 팬과 승인 대기 건수", async () => {
    const g = await paidGift();
    const email = capture(false);
    const result = await dispatchNotifications(depsWith(email));
    expect(result.ok).toBe(true);
    const mine = email.sent.filter((m) => m.outboxId === idOf(g.orderId, "approval_request"));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.to).toBe(psql(`select c.email from pii.account_contacts c join public.profiles p on p.id = c.account_id where p.login_id = 'haru_creator'`));
    expect(mine[0]!.text).not.toContain(g.orderNo);
    expect(mine[0]!.text).toMatch(/승인 대기: 총 \d+건/);
    // 보낸 팬(별빛) 이름이 DB 에서 와서 본문에 들어간다(2026-11-04 카카오 검수 반려)
    expect(mine[0]!.text).toContain("별빛님이 선물을 보내기 위해 승인을 요청했습니다."); // 문구는 2026-12-03 메일 다듬기(20d36f77) 판
    expect(mine[0]!.text).toContain("http://127.0.0.1:3311/creator/actions\n");
    expect(statusOf(g.orderId, "approval_request")).toBe("sent");
  });

  it("INV-N5 (S5, 동시): 일꾼 둘이 동시에 돌아도 줄마다 한 번만 보낸다", async () => {
    const orders = [await paidGift(), await paidGift(), await paidGift()];
    const a = capture(false, 30);
    const b = capture(false, 30);
    const [ra, rb] = await Promise.all([dispatchNotifications(depsWith(a)), dispatchNotifications(depsWith(b))]);
    expect(ra.ok && rb.ok).toBe(true);
    for (const o of orders) {
      const id = idOf(o.orderId, "approval_request");
      const times = [...a.sent, ...b.sent].filter((m) => m.outboxId === id).length;
      expect(times).toBe(1);
      expect(statusOf(o.orderId, "approval_request")).toBe("sent");
    }
    // 같은 줄을 한 번 더 돌려도 보낼 것이 없다(INV-N5 — 보냄은 끝)
    const again = capture(false);
    await dispatchNotifications(depsWith(again));
    const ids = new Set(orders.map((o) => idOf(o.orderId, "approval_request")));
    expect(again.sent.filter((m) => ids.has(m.outboxId))).toHaveLength(0);
  });

  it("INV-N8 · INV-NB2 (S2): 72시간이 지난 대기 요청에 일꾼이 재알림 줄을 만들고, 꺼내기 전에 승인됐으면 건너뛴다", async () => {
    settleSeedReminders();
    const waiting = await paidGift(1, undefined, { keepApprovalWindow: true });
    const approved = await paidGift(1, undefined, { keepApprovalWindow: true });
    // 그때 열린 승인 요청 창도 73시간 전 것으로 당긴다 — 창이 재알림 시각을 덮으면 재알림을 만들지 않는다(INV-NB2)
    psql(`update public.approval_notice_windows set opened_at = opened_at - interval '73 hours', ends_at = ends_at - interval '73 hours'`);
    // 승인된 주문의 재알림 줄이 먼저 생긴 뒤 승인되는 순서를 만든다: 일꾼이 도는 도중에 승인할 수 없으니, 줄을 먼저 만들고 승인한다
    psql(`update public.orders set registered_at = now() - interval '73 hours' where id = '${approved.orderId}'`);
    psql(`select public.notification_enqueue_due()`);
    expect(statusOf(approved.orderId, "approval_reminder", "email", 1)).toBe("pending");
    await approve(approved);
    // 대기 주문의 재알림 줄은 일꾼이 만들어야 한다(여기까지 없다)
    psql(`update public.orders set registered_at = now() - interval '73 hours' where id = '${waiting.orderId}'`);
    expect(statusOf(waiting.orderId, "approval_reminder", "email", 1)).toBe("");

    const email = capture(false);
    await dispatchNotifications(depsWith(email));
    expect(statusOf(waiting.orderId, "approval_reminder", "email", 1)).toBe("sent");
    expect(statusOf(approved.orderId, "approval_reminder", "email", 1)).toBe("skipped");
    expect(email.sent.some((m) => m.outboxId === idOf(approved.orderId, "approval_reminder", "email", 1))).toBe(false);
    const sent = email.sent.find((m) => m.outboxId === idOf(waiting.orderId, "approval_reminder", "email", 1))!;
    expect(sent.subject).toBe("[팬꾹] 선물 승인 기한 안내");
    expect(sent.text).toMatch(/별빛님의 선물 요청이 아직 승인 대기 중입니다\.\n\d+일 뒤에는 승인하지 않은 요청이 자동으로 반려됩니다\.\n선물 내용을 확인한 뒤 승인하거나 거절해 주세요\.\n\n승인 대기: 총 \d+건\n/);
  });

  it("INV-NB1 (S1): 일꾼이 끝난 창의 끝 통을 만들어 보낸다 — 건수는 보내는 순간의 대기 전체", async () => {
    const first = await paidGift(1, undefined, { keepApprovalWindow: true });
    const second = await paidGift(1, undefined, { keepApprovalWindow: true });
    const count = Number(psql(`select count(*) from public.approval_requests r join public.orders o on o.id = r.order_id join public.creators c on c.id = o.creator_id where c.name = '하루' and r.status = 'waiting'`));
    expect(idOf(second.orderId, "approval_request")).toBe("");
    psql(`update public.approval_notice_windows set opened_at = opened_at - interval '11 minutes', ends_at = ends_at - interval '11 minutes'`);
    const email = capture(false);
    await dispatchNotifications(depsWith(email));
    expect(statusOf(first.orderId, "approval_request")).toBe("sent");
    const last = email.sent.find((m) => m.outboxId === idOf(second.orderId, "approval_request", "email", 2))!;
    expect(last.text).toContain(`승인 대기: 총 ${count}건`);
    // 끝 통의 보낸 팬은 창 안에 쌓인 요청(second, 별빛)뿐 — 한 명
    expect(last.text).toContain("별빛님이 선물을 보내기 위해 승인을 요청했습니다.");
  });

  it("INV-N7 · INV-NB1: 템플릿 코드가 있으면 승인 요청은 카카오 줄도 보낸다 — 변수는 받는 사람·보낸 팬·승인 대기 건수. 이메일 줄도 간다", async () => {
    psql(`insert into ${TEMPLATES} (kind, template_code) values ('approval_request', 'TPL_APPROVAL_1')`);
    const g = await paidGift();
    const email = capture(false);
    const kakao = capture(true);
    await dispatchNotifications(depsWith(email, kakao));
    const k = kakao.sent.find((m) => m.outboxId === idOf(g.orderId, "approval_request", "kakao"))!;
    expect([k.templateCode, Object.keys(k.variables ?? {}).sort()]).toEqual(["TPL_APPROVAL_1", ["#{건수}", "#{보내는사람}", "#{수신자명}"]]);
    expect([k.variables?.["#{수신자명}"], k.variables?.["#{보내는사람}"]]).toEqual(["하루", "별빛님"]);
    expect(k.variables?.["#{건수}"]).toMatch(/^\d+$/);
    expect(statusOf(g.orderId, "approval_request", "kakao")).toBe("sent");
    expect(statusOf(g.orderId, "approval_request", "email")).toBe("sent");
  });

  it("INV-N6 (S6c): 두 칸을 다 끈 크리에이터에게도 승인 요청은 간다 — 꼭 가는 알림", async () => {
    psql(`insert into ${TEMPLATES} (kind, template_code) values ('approval_request', 'TPL_APPROVAL_1')`);
    const haru = `(select id from public.profiles where login_id = 'haru_creator')`;
    const saved = psql(`select notify_kakao || '|' || notify_email from pii.account_contacts where account_id = ${haru}`);
    psql(`update pii.account_contacts set notify_kakao = false, notify_email = false where account_id = ${haru}`);
    try {
      const g = await paidGift();
      await dispatchNotifications(depsWith(capture(false), capture(true)));
      expect(statusOf(g.orderId, "approval_request", "email")).toBe("sent");
      // 카카오 줄도 간다(설정을 꺼도 꼭 가는 알림)
      expect(statusOf(g.orderId, "approval_request", "kakao")).toBe("sent");
    } finally {
      const [k, m] = saved.split("|");
      psql(`update pii.account_contacts set notify_kakao = ${k === "true"}, notify_email = ${m === "true"} where account_id = ${haru}`);
    }
  });

  it("INV-N18 (S18, 2026-12-09): 차액이 생기면 일꾼이 별빛의 확인된 이메일로 추가 결제 알림을 한 번 보낸다 — 선물 상세 링크와 추가 금액", async () => {
    const g = await paidOrder(["small"]);
    expect((await measure(await labeled(g.boxIds[0]!), "medium")).data).toEqual({ result: "difference", amount_krw: 2000 });
    const email = capture(false);
    await dispatchNotifications(depsWith(email));
    const mine = email.sent.filter((m) => m.outboxId === idOf(g.orderId, "difference_due"));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.to).toBe(psql(`select c.email from pii.account_contacts c join public.profiles p on p.id = c.account_id where p.login_id = 'byeolbit_fan'`));
    expect(mine[0]!.text).toContain("보내신 상자가 신청한 크기보다 커서 추가 결제가 필요합니다.");
    expect(mine[0]!.text).toContain(`http://127.0.0.1:3311/gifts/${g.orderNo}`);
    expect(mine[0]!.text).toContain("추가 금액: 2,000원");
    expect(statusOf(g.orderId, "difference_due")).toBe("sent");
  });

  it("INV-N18 · INV-N6 (S6e, manual/0016 뒤): 알림을 모두 끈 별빛에게도 추가 결제 알림은 간다 — 꼭 가는 알림(2026-10-12)", async () => {
    const fan = `(select id from public.profiles where login_id = 'byeolbit_fan')`;
    const saved = psql(`select notify_kakao || '|' || notify_email from pii.account_contacts where account_id = ${fan}`);
    psql(`update pii.account_contacts set notify_kakao = false, notify_email = false where account_id = ${fan}`);
    try {
      const g = await paidOrder(["small"]);
      await measure(await labeled(g.boxIds[0]!), "medium");
      const email = capture(false);
      await dispatchNotifications(depsWith(email));
      expect(statusOf(g.orderId, "difference_due")).toBe("sent");
      expect(email.sent.filter((m) => m.outboxId === idOf(g.orderId, "difference_due"))).toHaveLength(1);
    } finally {
      const [k, m] = saved.split("|");
      psql(`update pii.account_contacts set notify_kakao = ${k === "true"}, notify_email = ${m === "true"} where account_id = ${fan}`);
    }
  });

  it("INV-N17 ② · INV-N6 (S2·S6e, manual/0016 뒤): 상자가 하나도 안 온 주문을 거절하면 알림을 모두 끈 별빛에게도 거절 알림이 한 번 간다 — 본문은 거절 문구이고 차단 여부는 없다", async () => {
    const fan = `(select id from public.profiles where login_id = 'byeolbit_fan')`;
    const saved = psql(`select notify_kakao || '|' || notify_email from pii.account_contacts where account_id = ${fan}`);
    psql(`update pii.account_contacts set notify_kakao = false, notify_email = false where account_id = ${fan}`);
    try {
      const g = await paidGift();
      expect((await (await signedInClient("haru_creator")).rpc("decline_gift", { p_request_id: g.requestId, p_block: false })).error).toBeNull();
      const email = capture(false);
      await dispatchNotifications(depsWith(email));
      const mine = email.sent.filter((m) => m.outboxId === idOf(g.orderId, "gift_undelivered"));
      expect(mine).toHaveLength(1);
      // 거절했다는 뜻은 전하되(2026-10-12 (2) D11 — 화면과 같은 문구, 2026-10-29 문구 4 「선물 수령을 거절했습니다」, 2026-12-03 제목은 「선물 수령 거절 안내」) 차단·크리에이터 닉네임은 없다
      expect(mine[0]!.subject).toBe("[팬꾹] 선물 수령 거절 안내");
      expect(mine[0]!.text).toContain("크리에이터가 선물 수령을 거절했습니다.");
      expect(mine[0]!.text).toContain("결제 금액은 환불해 드립니다.");
      expect(mine[0]!.text).toContain(`http://127.0.0.1:3311/gifts/${g.orderNo}`);
      for (const word of ["차단", "반려", "하루"]) expect(mine[0]!.text).not.toContain(word);
      expect(statusOf(g.orderId, "gift_undelivered")).toBe("sent");
    } finally {
      const [k, m] = saved.split("|");
      psql(`update pii.account_contacts set notify_kakao = ${k === "true"}, notify_email = ${m === "true"} where account_id = ${fan}`);
    }
  });

  it("INV-N6 (S6b, 실패경로): 알림을 모두 끈 별빛에게 출고 알림(끌 수 있는 알림)은 가지 않는다", async () => {
    const fan = `(select id from public.profiles where login_id = 'byeolbit_fan')`;
    const saved = psql(`select notify_kakao || '|' || notify_email from pii.account_contacts where account_id = ${fan}`);
    psql(`update pii.account_contacts set notify_kakao = false, notify_email = false where account_id = ${fan}`);
    try {
      const g = await paidGift();
      fanShippedRows(g.orderId, ["email"]);
      const email = capture(false);
      await dispatchNotifications(depsWith(email));
      expect(statusOf(g.orderId, "shipped")).toBe("skipped");
      expect(email.sent.some((m) => m.outboxId === idOf(g.orderId, "shipped"))).toBe(false);
    } finally {
      const [k, m] = saved.split("|");
      psql(`update pii.account_contacts set notify_kakao = ${k === "true"}, notify_email = ${m === "true"} where account_id = ${fan}`);
    }
  });

  it("INV-N6 (S6): 카카오 칸을 끈 팬의 출고 카카오 줄은 건너뛰고 이메일 줄은 보낸다", async () => {
    psql(`insert into ${TEMPLATES} (kind, template_code) values ('shipped', 'TPL_SHIPPED_1')`);
    const fan = `(select id from public.profiles where login_id = 'byeolbit_fan')`;
    const saved = psql(`select notify_kakao from pii.account_contacts where account_id = ${fan}`);
    psql(`update pii.account_contacts set notify_kakao = false where account_id = ${fan}`);
    try {
      const g = await paidGift();
      fanShippedRows(g.orderId, ["email", "kakao"]);
      const kakao = capture(true);
      await dispatchNotifications(depsWith(capture(false), kakao));
      const k = idOf(g.orderId, "shipped", "kakao");
      expect(statusOf(g.orderId, "shipped", "kakao")).toBe("skipped");
      expect(psql(`select error_code from ${OUTBOX} where id = '${k}'`)).toBe("no_contact");
      expect(kakao.sent.some((m) => m.outboxId === k)).toBe(false);
      expect(statusOf(g.orderId, "shipped", "email")).toBe("sent");
    } finally {
      psql(`update pii.account_contacts set notify_kakao = ${saved === "t"} where account_id = ${fan}`);
    }
  });

  it("INV-N10 (S10): 일꾼이 끝낸 줄에는 휴대폰·이메일 꼴의 값과 본문 문장이 없다", async () => {
    psql(`insert into ${TEMPLATES} (kind, template_code) values ('approval_request', 'TPL_APPROVAL_1')`);
    const g = await paidGift();
    const failing: Capture = { ...capture(false), send: async () => Promise.reject(new Error("550 haru@example.com 01012345678")) };
    // 번호·주소를 되풀이하는 오류는 메일 통로가 던진다
    await dispatchNotifications(depsWith(failing, capture(true)));
    const dump = psql(`select row_to_json(o)::text from ${OUTBOX} o where order_id = '${g.orderId}'`);
    expect(dump).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(dump).not.toMatch(PHONE_IN_TEXT);
    expect(dump).not.toContain("승인");
    expect(psql(`select error_code from ${OUTBOX} where id = '${idOf(g.orderId, "approval_request", "email")}'`)).toBe("send_failed");
  });
});
