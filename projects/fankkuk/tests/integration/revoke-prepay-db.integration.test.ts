import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createSupabasePaymentStore } from "@/entities/payment/api/supabase-payment-store";
import { SenderRefusedError } from "@/entities/payment/api/payment-store";
import { adminClient, deleteTestFollows, deleteTestOrders, holdRowLock, payTestOrder, psql, registerTestOrder, SEED, signedInClient } from "./helpers";
import { createTestCreator, removeTestCreator, TEST_CREATOR } from "./test-creator";
import { differenceToss, labeled, measure, paidOrder } from "./difference-helpers";

// 승인 취소 뒤 결제 전 주문 (creator-verification INV-V10·V24 — 2026-12-05 사용자 「추천대로」, payment INV-M22 ⑥) — 로컬 DB 에 실제로 붙는다.
// 결제 전 주문 = 등록만 되고 결제가 끝나지 않은 주문. 취소 뒤에는 결제 확정 시작·이어 하기가 거부되고 지금 할 일 줄이 사라진다.
// 받는 크리에이터의 이용 정지는 이 규칙이 아니다(member-suspension INV-MS9 — 그 시험은 member-suspension-db 에 있다).

const CREATOR = TEST_CREATOR.creatorId;

async function revoke(code = "other"): Promise<void> {
  const staff = await signedInClient("fankkuk_staff");
  const r = await staff.rpc("admin_revoke_creator", { p_creator_id: CREATOR, p_reason_code: code, p_memo: "" });
  if (r.error) throw new Error(`승인 취소 실패: ${r.error.message}`);
}

// 취소가 남긴 것을 지우고 다시 확인됨으로 — 확인됨은 승인 함수로만 켜지므로(INV-V6 트리거) 시험 준비처럼 트리거를 끈 구간에서
function restoreVerified(): void {
  psql(
    [
      "begin; set local session_replication_role = replica;",
      `delete from public.creator_verification_events where creator_id = '${CREATOR}';`,
      `update public.creators set identity_verified = true where id = '${CREATOR}';`,
      "commit;",
    ].join(" "),
  );
}

const paymentStatus = (tossOrderId: string) => psql(`select status from public.payments where toss_order_id = '${tossOrderId}'`);

async function unpaidRows(orderNo: string): Promise<number> {
  const fan = await signedInClient("byeolbit_fan");
  const { data, error } = await fan.rpc("my_action_items");
  if (error) throw new Error(error.message);
  return (data as { kind: string; order_no: string }[]).filter((r) => r.kind === "unpaid" && r.order_no === orderNo).length;
}

beforeAll(() => {
  createTestCreator();
  restoreVerified();
});
afterEach(() => {
  deleteTestOrders();
  deleteTestFollows();
  restoreVerified();
});
afterAll(() => {
  removeTestCreator();
});

describe("승인 취소 뒤 결제 전 주문 (creator-verification INV-V10 · payment INV-M22 ⑥)", () => {
  it("INV-V10 (S10k, 실패경로): 취소 뒤 결제 확정 시작은 「인증 전」으로 거부되고 결제는 대기 그대로다 — 취소 전에는 된다", async () => {
    const before = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: CREATOR });
    // 취소 전 — 같은 함수가 받아 준다(막은 것이 취소였는지 확인)
    expect((await adminClient().rpc("claim_payment", { p_toss_order_id: before.tossOrderId })).data).toBe(true);

    const o = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: CREATOR });
    await revoke("other");
    const r = await adminClient().rpc("claim_payment", { p_toss_order_id: o.tossOrderId });
    expect(r.error?.code).toBe("FKV22");
    expect(paymentStatus(o.tossOrderId)).toBe("pending");
  });

  it("INV-V10 (S10k): 앱의 결제 저장소는 이 거부를 「인증 전」 오류로 바꾼다 — 결제 확정 흐름이 승인 API 를 부르지 않고 이유를 알리는 근거", async () => {
    const o = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: CREATOR });
    await revoke("other");
    const store = createSupabasePaymentStore(adminClient());
    const err = await store.claim(o.tossOrderId).then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(SenderRefusedError);
    expect((err as SenderRefusedError).reason).toBe("unverified");
  });

  it("INV-V10 (S10k): 사유와 관계없이 같다 — 「채널 주인 아님」 취소도 거부", async () => {
    const o = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: CREATOR });
    await revoke("not_owner_confirmed");
    expect((await adminClient().rpc("claim_payment", { p_toss_order_id: o.tossOrderId })).error?.code).toBe("FKV22");
    expect(paymentStatus(o.tossOrderId)).toBe("pending");
  });

  it("INV-V10 (S10l, 실패경로) · INV-M22 ⑥: 취소 뒤에도 지금 할 일의 「결제 미완료」 줄은 그대로 보이고, 이어 하기는 「인증 전」으로 거부된다", async () => {
    const o = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: CREATOR });
    expect(await unpaidRows(o.orderNo)).toBe(1);
    await revoke("other");
    // 줄을 없애면 그 줄을 근거로 그리는 보낸 선물 카드·선물 상세까지 사라진다(상세 404) — 보이는 것은 그대로 두고 누를 때 이유를 알린다
    expect(await unpaidRows(o.orderNo)).toBe(1);
    const fan = await signedInClient("byeolbit_fan");
    const r = await fan.rpc("resume_gift_payment", { p_order_no: o.orderNo });
    expect(r.error?.code).toBe("FKV22");
    // 결제 번호가 바뀌지 않았다(대체됨 기록 없음)
    expect(psql(`select count(*) from public.payment_superseded_attempts where toss_order_id = '${o.tossOrderId}'`)).toBe("0");
  });

  it("INV-V10 (S10l): 다시 승인되면 24시간 안의 그 주문은 다시 이어 할 수 있다", async () => {
    const o = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: CREATOR });
    await revoke("other");
    restoreVerified();
    const fan = await signedInClient("byeolbit_fan");
    expect((await fan.rpc("resume_gift_payment", { p_order_no: o.orderNo })).error).toBeNull();
  });

  it("INV-V10 (S10m): 결제까지 끝난 주문은 취소 뒤에도 그대로다 — 끝난 첫 결제 줄에 결제 확정 시작이 다시 와도 「인증 전」이 아니라 지금처럼 「이미 처리됨」", async () => {
    const o = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: CREATOR });
    await payTestOrder(o);
    const snapshot = () => psql(`select o.status || '|' || p.status from public.orders o join public.payments p on p.order_id = o.id and p.kind = 'initial' where o.id = '${o.orderId}'`);
    const before = snapshot();
    await revoke("other");
    expect(snapshot()).toBe(before);
    const again = await adminClient().rpc("claim_payment", { p_toss_order_id: o.tossOrderId });
    expect(again.error).toBeNull();
    expect(again.data).toBe(false);
  });

  it("INV-V10 (S10m): 결제까지 끝난 주문의 차액 결제는 받는 크리에이터가 인증 전이 돼도 지금처럼 시작된다", async () => {
    // 차액 주문 도구는 별빛 → 하루(시드)로만 만든다 — 하루의 취소 기록을 지우지 않도록 확인됨 칸만 잠깐 끄고 되돌린다
    const g = await paidOrder(["small"]);
    const qr = await labeled(g.boxIds[0]!);
    expect((await measure(qr, "medium")).error).toBeNull();
    const toss = differenceToss(g.orderId);
    expect(toss).not.toBe("");
    const setHaru = (v: boolean) => psql(`begin; set local session_replication_role = replica; update public.creators set identity_verified = ${v} where id = '${SEED.haruCreatorId}'; commit;`);
    setHaru(false);
    try {
      expect((await adminClient().rpc("claim_difference_payment", { p_toss_order_id: toss })).data).toBe(true);
    } finally {
      setHaru(true);
    }
  });

  it("INV-V24 (S24c, 동시·실패경로): 승인 취소가 먼저 크리에이터 행을 쥐고 있으면, 그 사이 시작한 결제 확정 시작은 취소가 끝날 때까지 기다렸다가 「인증 전」으로 거부된다", async () => {
    const o = await registerTestOrder(1, { senderId: SEED.fanId, creatorId: CREATOR });
    const operator = psql("select id from public.profiles where login_id = 'fankkuk_staff'");
    // 실제 취소 함수를 한 처리 안에서 부르고 2초 쥔다 — 그 사이 결제 확정 시작이 잠금 전 값(확인됨)을 읽고 통과하면 실패
    const held = await holdRowLock(`select public.cv_revoke('${CREATOR}', 'channel_gone', '시험', '${operator}')`, 2);
    const r = await adminClient().rpc("claim_payment", { p_toss_order_id: o.tossOrderId });
    await held.released;
    expect(r.error?.code).toBe("FKV22");
    expect(paymentStatus(o.tossOrderId)).toBe("pending");
  });
});
