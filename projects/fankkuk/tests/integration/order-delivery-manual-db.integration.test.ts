import { readFileSync } from "node:fs";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { giftBoxes } from "./gift-reply-helpers";
import { deleteTestOrders, holdRowLock, psql, SEED, signedInClient } from "./helpers";
import { approve, FAN_PASS, fanSetsWaybill, finishPrint, inspect, paidGift, receiveAndLabel, waybill, type Unit } from "./office-helpers";

// 택배사 연결 전 팬 선물 주문의 배송 칸 — 출고 순간 배송 중(INV-DS1), 대표만 배송 완료·되돌리기(INV-DS15). docs/specs/delivery-status.md S15~S15e.
// fankkuk_admin = 대표(시드 owner_setting), fankkuk_staff = 직원.

const setSource = (s: "estimate" | "webhook") => psql(`update public.delivery_settings set source = '${s}'`);

afterEach(() => {
  setSource("estimate");
  deleteTestOrders();
});
afterAll(() => setSource("estimate"));

const deliveryOf = (orderId: string) => psql(`select coalesce(delivery, '-') || '|' || (delivered_at is not null) from public.orders where id = '${orderId}'`);

type Change = { from: string; to: string; who: string };
function changes(orderId: string): Change[] {
  const out = psql(
    `select coalesce(c.from_delivery, '-') || '|' || c.to_delivery || '|' || coalesce(p.login_id, '')
     from public.order_delivery_changes c left join public.profiles p on p.id = c.actor
     where c.order_id = '${orderId}' order by c.at, c.id`,
  );
  return out === "" ? [] : out.split("\n").map((l) => { const [from, to, who] = l.split("|"); return { from, to, who }; });
}

const deliveryNotices = (orderId: string) =>
  psql(
    `select (select count(*) from public.notification_outbox where order_id = '${orderId}' and kind in ('in_transit', 'delivered'))
          + (select count(*) from public.notification_digest_items where order_id = '${orderId}' and kind in ('in_transit', 'delivered'))`,
  );

/** 승인 → 입고·라벨 → 검수 통과 → 송장 출력까지. 출고 확정은 부르는 쪽이 한다 */
async function printedGift(): Promise<{ g: Unit; qr: string; out: string }> {
  const g = await paidGift();
  await approve(g);
  const no = waybill();
  await fanSetsWaybill(g.boxIds[0]!, no);
  const staff = await signedInClient("fankkuk_staff");
  const qr = await receiveAndLabel(staff, no);
  expect(await inspect(staff, qr, FAN_PASS)).toBe("inspected");
  const out = waybill();
  expect(finishPrint(qr, out)).toBeNull();
  return { g, qr, out };
}

async function ship(qr: string, out: string): Promise<void> {
  const r = await (await signedInClient("fankkuk_staff")).rpc("office_confirm_shipment", { p_qr: qr, p_waybill: out });
  if (r.error) throw new Error(`office_confirm_shipment 실패: ${r.error.code} ${r.error.message}`);
}

async function shippedGift(): Promise<Unit> {
  const { g, qr, out } = await printedGift();
  await ship(qr, out);
  return g;
}

const setDelivery = async (login: string, orderNo: string, to: string) =>
  (await signedInClient(login)).rpc("admin_set_order_delivery", { p_order_no: orderNo, p_to: to });

describe("출고 순간 배송 중 (INV-DS1, S15e)", () => {
  it("INV-DS1 S15e: estimate 에서 출고 확정 → 같은 처리에서 배송 칸 in_transit, 받은 날짜 없음, 기록·알림 없음", async () => {
    const { g, qr, out } = await printedGift();
    expect(deliveryOf(g.orderId)).toBe("-|false");
    await ship(qr, out);
    expect(psql(`select status from public.orders where id = '${g.orderId}'`)).toBe("shipped");
    expect(deliveryOf(g.orderId)).toBe("in_transit|false");
    expect(changes(g.orderId)).toEqual([]);
    expect(deliveryNotices(g.orderId)).toBe("0");
  });

  it("INV-DS1 S15e (실패경로): webhook 이면 출고해도 배송 칸은 비어 있다 — 택배사 상태가 채운다", async () => {
    const { g, qr, out } = await printedGift();
    setSource("webhook");
    await ship(qr, out);
    expect(deliveryOf(g.orderId)).toBe("-|false");
  });
});

describe("출고 순간 배송 중 — 그 밖의 출고 길과 이미 출고된 주문 (INV-DS1)", () => {
  it("INV-DS1 S15e: 대표의 스캔 없이 출고(office_advance_without_scan 'ship')도 같은 처리에서 배송 중", async () => {
    const { g, qr, out } = await printedGift();
    const r = await (await signedInClient("fankkuk_admin")).rpc("office_advance_without_scan", { p_qr: qr, p_step: "ship", p_waybill: out });
    expect(r.error).toBeNull();
    expect(deliveryOf(g.orderId)).toBe("in_transit|false");
  });

  // 마이그레이션 파일의 그 update 문을 그대로 읽어 다시 돌린다 — 시험이 문장을 따로 베껴 두면 파일이 바뀌어도 모른다
  const backfillSql = (() => {
    const file = readFileSync(new URL("../../supabase/migrations/20261211000300_order_delivery_manual.sql", import.meta.url), "utf8");
    const m = /update public\.orders o set delivery = 'in_transit'[\s\S]*?;/.exec(file);
    if (!m) throw new Error("마이그레이션에서 빈 배송 칸 채우기 문을 찾지 못했다");
    return m[0];
  })();

  it("INV-DS1: 이미 출고됐고 배송 칸이 빈 주문은 estimate 에서 배송 중으로 채워지고, 다시 돌려도 결과가 같다 — 배송 완료·출고 전 주문은 그대로", () => {
    const [empty] = giftBoxes(SEED.fanId, SEED.haruCreatorId, 1);
    const [done] = giftBoxes(SEED.fanId, SEED.haruCreatorId, 1);
    const [notYet] = giftBoxes(SEED.fanId, SEED.haruCreatorId, 1, "inspected");
    psql(`update public.orders set delivery = 'delivered' where id = '${done!.orderId}'`);
    expect(deliveryOf(empty!.orderId)).toBe("-|false");
    psql(backfillSql);
    expect(deliveryOf(empty!.orderId)).toBe("in_transit|false");
    expect(deliveryOf(done!.orderId)).toBe("delivered|true");
    expect(deliveryOf(notYet!.orderId)).toBe("-|false");
    psql(backfillSql);
    expect(deliveryOf(empty!.orderId)).toBe("in_transit|false");
    expect(deliveryOf(done!.orderId)).toBe("delivered|true");
  });

  it("INV-DS1 (실패경로): webhook 이면 빈 칸 채우기가 아무것도 바꾸지 않는다", () => {
    const [empty] = giftBoxes(SEED.fanId, SEED.haruCreatorId, 1);
    setSource("webhook");
    psql(backfillSql);
    expect(deliveryOf(empty!.orderId)).toBe("-|false");
  });
});

describe("대표의 배송 완료·되돌리기 (INV-DS15, S15)", () => {
  it("INV-DS15 S15: 대표가 배송 완료 → delivered·받은 날짜·기록 한 줄, 되돌리면 in_transit·받은 날짜 비움·기록 두 줄째, 알림 없음", async () => {
    const g = await shippedGift();
    const done = await setDelivery("fankkuk_admin", g.orderNo, "delivered");
    expect(done.error).toBeNull();
    expect(done.data).toBe(true);
    expect(deliveryOf(g.orderId)).toBe("delivered|true");
    expect(changes(g.orderId)).toEqual([{ from: "in_transit", to: "delivered", who: "fankkuk_admin" }]);

    const back = await setDelivery("fankkuk_admin", g.orderNo, "in_transit");
    expect(back.error).toBeNull();
    expect(back.data).toBe(true);
    expect(deliveryOf(g.orderId)).toBe("in_transit|false");
    expect(changes(g.orderId)).toEqual([
      { from: "in_transit", to: "delivered", who: "fankkuk_admin" },
      { from: "delivered", to: "in_transit", who: "fankkuk_admin" },
    ]);
    expect(deliveryNotices(g.orderId)).toBe("0");
  });

  it("INV-DS15 ⑦ (INV-DS5): 배송 완료로 바꿔도 주문 상태는 shipped 그대로다 — 탈퇴·주소 삭제 기준(출고)은 이 칸을 보지 않는다", async () => {
    const g = await shippedGift();
    expect((await setDelivery("fankkuk_admin", g.orderNo, "delivered")).error).toBeNull();
    expect(psql(`select status from public.orders where id = '${g.orderId}'`)).toBe("shipped");
    expect(psql(`select public.order_is_finished('${g.orderId}')`)).toBe("t");
  });

  it("INV-DS15 ④ S15d (실패경로): 같은 값으로 두 번 → 바뀐 것 없음(false), 기록 한 줄", async () => {
    const g = await shippedGift();
    expect((await setDelivery("fankkuk_admin", g.orderNo, "delivered")).data).toBe(true);
    const again = await setDelivery("fankkuk_admin", g.orderNo, "delivered");
    expect(again.error).toBeNull();
    expect(again.data).toBe(false);
    expect(changes(g.orderId)).toHaveLength(1);
  });

  it("INV-DS15 ① S15b (실패경로): 직원 운영자·팬·크리에이터 → 42501, 배송 칸 그대로, 기록 없음", async () => {
    const g = await shippedGift();
    for (const login of ["fankkuk_staff", "byeolbit_fan", "haru_creator"]) {
      expect((await setDelivery(login, g.orderNo, "delivered")).error?.code).toBe("42501");
    }
    expect(deliveryOf(g.orderId)).toBe("in_transit|false");
    expect(changes(g.orderId)).toEqual([]);
  });

  it("INV-DS15 ② S15c (실패경로): webhook 이면 대표도 거부, 배송 칸 그대로", async () => {
    const g = await shippedGift();
    setSource("webhook");
    expect((await setDelivery("fankkuk_admin", g.orderNo, "delivered")).error?.code).toBe("55000");
    expect(deliveryOf(g.orderId)).toBe("in_transit|false");
    expect(changes(g.orderId)).toEqual([]);
  });

  it("INV-DS15 ③ S15c (실패경로): 출고 전 주문 · 없는 값 · 없는 주문 → 거부, 기록 없음", async () => {
    const { g } = await printedGift();
    expect((await setDelivery("fankkuk_admin", g.orderNo, "delivered")).error?.code).toBe("55000");
    expect(deliveryOf(g.orderId)).toBe("-|false");
    const shipped = await shippedGift();
    expect((await setDelivery("fankkuk_admin", shipped.orderNo, "arrived")).error?.code).toBe("22023");
    expect((await setDelivery("fankkuk_admin", "FC-ZZZZZZZ", "delivered")).error?.code).toBe("P0002");
    expect(changes(g.orderId)).toEqual([]);
    expect(changes(shipped.orderId)).toEqual([]);
  });

  it("INV-DS15 ④ S15d (실패경로): 기록 줄은 고치거나 지울 수 없고, 로그인 사용자는 읽지도 쓰지도 못한다", async () => {
    const g = await shippedGift();
    expect((await setDelivery("fankkuk_admin", g.orderNo, "delivered")).error).toBeNull();
    expect(() => psql(`update public.order_delivery_changes set to_delivery = 'in_transit' where order_id = '${g.orderId}'`)).toThrow();
    expect(() => psql(`delete from public.order_delivery_changes where order_id = '${g.orderId}'`)).toThrow();
    expect(changes(g.orderId)).toHaveLength(1);
    const owner = await signedInClient("fankkuk_admin");
    expect((await owner.from("order_delivery_changes").select("id")).error?.code).toBe("42501");
    expect((await owner.from("order_delivery_changes").insert({ order_id: g.orderId, to_delivery: "delivered" })).error).not.toBeNull();
  });

  it("INV-DS15 ⑥ (동시성): 주문 줄을 잡은 처리가 설정을 webhook 으로 바꾸고 끝나면, 기다리던 대표의 변경은 바뀐 설정으로 판정돼 거부된다", async () => {
    const g = await shippedGift();
    const lock = await holdRowLock(
      `update public.delivery_settings set source = 'webhook'; select 1 from public.orders where id = '${g.orderId}' for update`,
      2,
    );
    const r = await setDelivery("fankkuk_admin", g.orderNo, "delivered");
    await lock.released;
    expect(r.error?.code).toBe("55000");
    expect(deliveryOf(g.orderId)).toBe("in_transit|false");
    expect(changes(g.orderId)).toEqual([]);
  });
});

describe("크리에이터 「받은 선물」 (INV-DS2·DS15)", () => {
  type Received = { order_no: string; delivery: string | null; reply_state: string };
  const received = async (orderNo: string) =>
    ((await (await signedInClient("haru_creator")).rpc("my_received_boxes")).data as Received[]).filter((r) => r.order_no === orderNo);

  it("INV-DS15 (S15): 받은 상자 읽기에 주문 배송 칸이 온다 — 출고 직후 배송 중, 대표가 바꾸면 배송 완료, 되돌리면 다시 배송 중", async () => {
    const g = await shippedGift();
    expect((await received(g.orderNo)).map((r) => r.delivery)).toEqual(["in_transit"]);
    expect((await setDelivery("fankkuk_admin", g.orderNo, "delivered")).error).toBeNull();
    const after = await received(g.orderNo);
    expect(after.map((r) => r.delivery)).toEqual(["delivered"]);
    expect(after[0]!.reply_state).toBe("none"); // 받았어요 기록을 지어내지 않는다 — 도착은 배송 칸으로만 보인다
    expect((await setDelivery("fankkuk_admin", g.orderNo, "in_transit")).error).toBeNull();
    expect((await received(g.orderNo)).map((r) => r.delivery)).toEqual(["in_transit"]);
  });
});

describe("운영자 주문 배송 칸 읽기 (INV-DS15)", () => {
  it("INV-DS15: 운영자는 넘긴 주문 가운데 출고된 주문의 배송 칸·받은 날짜를 읽고, 운영자가 아니면 빈 결과", async () => {
    const g = await shippedGift();
    expect((await setDelivery("fankkuk_admin", g.orderNo, "delivered")).error).toBeNull();
    for (const login of ["fankkuk_admin", "fankkuk_staff"]) {
      const r = await (await signedInClient(login)).rpc("admin_order_deliveries", { p_order_nos: [g.orderNo, "FC-ZZZZZZZ"] });
      expect(r.error).toBeNull();
      const rows = r.data as { order_no: string; delivery: string; delivered_at: string | null }[];
      expect(rows).toHaveLength(1);
      expect(rows[0]!.order_no).toBe(g.orderNo);
      expect(rows[0]!.delivery).toBe("delivered");
      expect(rows[0]!.delivered_at).not.toBeNull();
      expect(Object.keys(rows[0]!).sort()).toEqual(["delivered_at", "delivery", "order_no"]);
    }
    const fan = await (await signedInClient("byeolbit_fan")).rpc("admin_order_deliveries", { p_order_nos: [g.orderNo] });
    expect(fan.data ?? []).toEqual([]);
    // 전부 읽는 길은 없다 — null 이나 500개 넘는 배열은 거부
    const staff = await signedInClient("fankkuk_staff");
    expect((await staff.rpc("admin_order_deliveries", { p_order_nos: null })).error?.code).toBe("22023");
    const many = Array.from({ length: 501 }, (_, i) => `FC-B${String(i).padStart(4, "0")}`);
    expect((await staff.rpc("admin_order_deliveries", { p_order_nos: many })).error?.code).toBe("22023");
  });
});
