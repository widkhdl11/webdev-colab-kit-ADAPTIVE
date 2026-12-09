import { afterEach, describe, expect, it } from "vitest";
import { adminClient, anonClient, approveRpc, creatorActorOf, deleteTestOrders, payTestOrder, psql, registerTestOrder, signedInClient } from "./helpers";
import { deleteTestRevgifts, paidShareFor, PROFILE } from "./revgift-helpers";

// 운영자 주문 목록·주문 상세·결제 내역 크리에이터 칸 (admin-console INV-K22·K23·K21 덧붙임, 시나리오 S21c·S22~S23f).
// 새 읽기 함수 셋(admin_order_rows · admin_order_detail · admin_payment_list)만 본다. 기존 admin_payment_rows 의 응답은 그대로여야 한다.

afterEach(() => {
  deleteTestOrders();
  deleteTestRevgifts();
});

type OrderRow = {
  order_no: string;
  fan_id: string;
  creator_profile_id: string | null;
  recent: boolean;
  stage: string;
  approval_state: string;
  approval_due_at: string | null;
} & Record<string, unknown>;
type Detail = Record<string, unknown> | null;

async function orderRowsAs(loginId: string): Promise<OrderRow[]> {
  const { data, error } = await (await signedInClient(loginId)).rpc("admin_order_rows");
  expect(error).toBeNull();
  return (data ?? []) as OrderRow[];
}

async function orderRow(orderNo: string, loginId = "fankkuk_admin"): Promise<OrderRow | undefined> {
  return (await orderRowsAs(loginId)).find((r) => r.order_no === orderNo);
}

async function detailAs(loginId: string, orderNo: string): Promise<Detail> {
  const { data, error } = await (await signedInClient(loginId)).rpc("admin_order_detail", { p_order_no: orderNo });
  expect(error).toBeNull();
  return (data ?? null) as Detail;
}

async function paid(): Promise<{ orderId: string; orderNo: string; requestId: string }> {
  const o = await registerTestOrder();
  const requestId = await payTestOrder(o);
  return { orderId: o.orderId, orderNo: o.orderNo, requestId };
}

async function cancelApproval(requestId: string): Promise<void> {
  const r = await adminClient().rpc("cancel_approval", { p_actor_id: creatorActorOf(requestId), p_request_id: requestId });
  expect(r.error).toBeNull();
}

/** 응답 안의 모든 키 이름(깊이 상관없이) */
function allKeys(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => allKeys(x, out));
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      allKeys(x, out);
    }
  }
  return out;
}

/** 주문의 첫 상자에 결제 한 줄을 더 넣는다 — 금액 맞춤 트리거는 시험에서만 끈다(차액 금액 계산은 이 시험의 대상이 아니다) */
function addDifferencePayment(orderId: string, status: "done" | "failed" | "pending", expired = false): void {
  const key = status === "done" ? "'pk_' || substr(md5(random()::text), 1, 12)" : "null";
  psql(
    `begin; set local session_replication_role = replica;
     insert into public.payments (order_id, kind, box_id, toss_order_id, amount_krw, goods_krw, service_fee_krw, inspection_fee_krw, shipping_fee_krw, status, payment_key, settled_at, expired_at)
     select o.id, 'difference', b.id, 'diff' || substr(md5(random()::text), 1, 16), 3000, 0, 0, 0, 3000, '${status}', ${key},
            ${status === "done" ? "now()" : "null"}, ${expired ? "now()" : "null"}
     from public.orders o join public.boxes b on b.order_id = o.id and b.seq = 1 where o.id = '${orderId}';
     commit;`,
  );
}

const paymentSettledAt = (orderId: string, sqlTime: string) =>
  psql(`update public.payments set settled_at = ${sqlTime} where order_id = '${orderId}' and kind = 'initial'`);

describe("INV-K22: 운영자 주문 목록", () => {
  it("INV-K22 (S22): 결제를 마친 팬 선물 주문만 한 건 한 줄 — 결제 전 주문은 없다", async () => {
    const g = await paid();
    const unpaid = await registerTestOrder();
    const rows = await orderRowsAs("fankkuk_admin");
    expect(rows.filter((r) => r.order_no === g.orderNo)).toHaveLength(1);
    expect(rows.find((r) => r.order_no === unpaid.orderNo)).toBeUndefined();
    const row = rows.find((r) => r.order_no === g.orderNo)!;
    expect(row.box_count).toBe(1);
    expect(row.stage).toBe("registered");
    expect(row.fan_nickname).toBe(psql(`select p.nickname from public.orders o join public.profiles p on p.id = o.fan_id where o.id = '${g.orderId}'`));
    expect(row.creator_name).toBe(psql(`select c.name from public.orders o join public.creators c on c.id = o.creator_id where o.id = '${g.orderId}'`));
  });

  it("INV-K22 (S22): 직원도 대표와 같은 목록을 본다", async () => {
    const g = await paid();
    expect(await orderRow(g.orderNo, "fankkuk_staff")).toEqual(await orderRow(g.orderNo, "fankkuk_admin"));
  });

  it("INV-K22 (S22b, 실패경로): 팬·크리에이터가 부르면 빈 결과", async () => {
    await paid();
    expect(await orderRowsAs("byeolbit_fan")).toEqual([]);
    expect(await orderRowsAs("haru_creator")).toEqual([]);
  });

  it("INV-K22 (S22b, 실패경로): 로그인하지 않은 사람은 새 읽기 함수 셋을 부를 수 없다 — 권한 오류, 값 없음", async () => {
    const g = await paid();
    const anon = anonClient();
    for (const [fn, args] of [["admin_order_rows", {}], ["admin_order_detail", { p_order_no: g.orderNo }], ["admin_payment_list", {}]] as const) {
      const r = await anon.rpc(fn, args);
      expect(r.error, fn).not.toBeNull();
      expect(r.data ?? null, fn).toBeNull();
    }
  });

  it("INV-K22: 최근 결제가 위 — 결제 시각이 늦은 주문이 먼저 온다", async () => {
    const older = await paid();
    const newer = await paid();
    paymentSettledAt(older.orderId, "now() - interval '2 hours'");
    paymentSettledAt(newer.orderId, "now() - interval '1 hour'");
    const nos = (await orderRowsAs("fankkuk_admin")).map((r) => r.order_no);
    expect(nos.indexOf(newer.orderNo)).toBeGreaterThanOrEqual(0);
    expect(nos.indexOf(newer.orderNo)).toBeLessThan(nos.indexOf(older.orderNo));
  });

  it("INV-K22 (S22): 차액 결제가 있어도 주문은 한 줄이다", async () => {
    const g = await paid();
    addDifferencePayment(g.orderId, "done");
    expect((await orderRowsAs("fankkuk_admin")).filter((r) => r.order_no === g.orderNo)).toHaveLength(1);
  });

  it("INV-K22 (S22c): 최근 24시간 — 23시간 59분 전 결제는 들고 24시간 1분 전은 빠진다", async () => {
    const g = await paid();
    paymentSettledAt(g.orderId, "now() - interval '23 hours 59 minutes'");
    expect((await orderRow(g.orderNo))!.recent).toBe(true);
    paymentSettledAt(g.orderId, "now() - interval '24 hours 1 minute'");
    expect((await orderRow(g.orderNo))!.recent).toBe(false);
  });

  it("INV-K22 (S22d): 승인 상태 — 대기·승인 완료·거절·주문 취소", async () => {
    const waiting = await paid();
    const approved = await paid();
    const declined = await paid();
    const canceled = await paid();
    expect((await approveRpc(approved.requestId)).data).toBe("approved");
    expect((await (await signedInClient("haru_creator")).rpc("decline_gift", { p_request_id: declined.requestId, p_block: false })).error).toBeNull();
    expect((await (await signedInClient("byeolbit_fan")).rpc("cancel_my_gift", { p_order_no: canceled.orderNo })).error).toBeNull();
    const rows = await orderRowsAs("fankkuk_admin");
    const state = (no: string) => rows.find((r) => r.order_no === no)?.approval_state;
    expect([state(waiting.orderNo), state(approved.orderNo), state(declined.orderNo), state(canceled.orderNo)]).toEqual([
      "waiting",
      "approved",
      "declined",
      "canceled",
    ]);
  });

  it("INV-K22·K21 (S22d2, 실패경로): 기한이 지나면 자동 처리 전이어도 자동 반려 — 승인 상태가 결제·환불 줄의 승인 칸과 같다", async () => {
    const fresh = await paid();
    const late = await paid();
    const approved = await paid();
    await approveRpc(approved.requestId);
    const due = (await orderRow(late.orderNo))!.approval_due_at!;
    const gapSec = psql(`select extract(epoch from ('${due}'::timestamptz - registered_at))::bigint from public.orders where id = '${late.orderId}'`);
    psql(`update public.orders set registered_at = now() - make_interval(secs => ${gapSec} + 60) where id = '${late.orderId}'`);
    expect(psql(`select status from public.orders where id = '${late.orderId}'`)).toBe("registered");

    const orders = await orderRowsAs("fankkuk_admin");
    const { data } = await (await signedInClient("fankkuk_admin")).rpc("admin_payment_rows");
    const payments = (data ?? []) as { order_no: string; payment_kind: string; approval_state: string | null }[];
    for (const g of [fresh, late, approved]) {
      const fromOrders = orders.find((r) => r.order_no === g.orderNo)?.approval_state;
      const fromPayments = payments.find((p) => p.order_no === g.orderNo && p.payment_kind === "initial")?.approval_state;
      expect(fromOrders).toBe(fromPayments);
    }
    expect(orders.find((r) => r.order_no === late.orderNo)?.approval_state).toBe("expired");
  });

  it("INV-K22 (S22d2): 입고 전 승인 취소로 돌아온 주문은 다시 승인 대기 — 기한은 처음 결제 기준 그대로", async () => {
    const g = await paid();
    const dueBefore = (await orderRow(g.orderNo))!.approval_due_at;
    await approveRpc(g.requestId);
    expect((await orderRow(g.orderNo))!.approval_state).toBe("approved");
    await cancelApproval(g.requestId);
    const after = (await orderRow(g.orderNo))!;
    expect(after.approval_state).toBe("waiting");
    expect(Date.parse(after.approval_due_at!)).toBe(Date.parse(dueBefore!));
  });

  it("INV-K22 (S22f): 회원 거르기에 쓰는 보낸 팬·받은 크리에이터 계정 ID 를 준다", async () => {
    const g = await paid();
    const row = (await orderRow(g.orderNo))!;
    expect(row.fan_id).toBe(psql(`select fan_id from public.orders where id = '${g.orderId}'`));
    expect(row.creator_profile_id).toBe(psql(`select c.profile_id from public.orders o join public.creators c on c.id = o.creator_id where o.id = '${g.orderId}'`));
  });
});

describe("INV-K23: 운영자 주문 상세", () => {
  it("INV-K23 (S23): 결제·승인·상자·취소·환불이 한 응답에 있다", async () => {
    const g = await paid();
    const d = (await detailAs("fankkuk_admin", g.orderNo))!;
    expect(d.paid).toBe(true);
    expect(Object.keys(d).sort()).toEqual(["approval", "boxes", "cancellation", "paid", "payments", "refunds", "summary"]);
    expect((d.summary as Record<string, unknown>).order_no).toBe(g.orderNo);
    expect(d.payments).toHaveLength(1);
    expect((d.payments as Record<string, unknown>[])[0]).toMatchObject({ kind: "initial", status: "done" });
    expect(d.boxes).toHaveLength(1);
    expect((d.approval as Record<string, unknown>).state).toBe("waiting");
    expect(d.cancellation).toBeNull();
    expect(d.refunds).toEqual([]);
  });

  it("INV-K23 (S23): 결제 구역은 완료·대기 결제만 — 실패·기한 지난 결제는 없다", async () => {
    // 차액 결제는 상자마다 하나라 상태마다 주문을 따로 만든다
    const kinds = async (orderNo: string) =>
      ((await detailAs("fankkuk_admin", orderNo))!.payments as { kind: string; status: string; box_seq: number | null }[]).map((x) => `${x.kind}:${x.status}:${x.box_seq}`).sort();
    const done = await paid();
    addDifferencePayment(done.orderId, "done");
    expect(await kinds(done.orderNo)).toEqual(["difference:done:1", "initial:done:null"]);
    const failed = await paid();
    addDifferencePayment(failed.orderId, "failed");
    expect(await kinds(failed.orderNo)).toEqual(["initial:done:null"]);
    const expired = await paid();
    addDifferencePayment(expired.orderId, "pending", true);
    expect(await kinds(expired.orderNo)).toEqual(["initial:done:null"]);
  });

  it("INV-K23·K8 (S23·S23d): 크리에이터 사정 취소된 주문 — 취소 칸과 환불 칸이 정해진 것뿐이고, 취소한 쪽은 운영자", async () => {
    const g = await paid();
    const r = await (await signedInClient("fankkuk_admin")).rpc("admin_cancel_for_creator", { p_order_no: g.orderNo, p_reason: "시험 사유" });
    expect(r.error).toBeNull();
    const d = (await detailAs("fankkuk_admin", g.orderNo))!;
    const c = d.cancellation as Record<string, unknown>;
    expect(Object.keys(c).sort()).toEqual(["by", "canceled_at", "kind"]);
    expect(c).toMatchObject({ kind: "creator", by: "operator" });
    // 환불 줄은 대표가 환불을 누를 때 생긴다 — 메모·오류 칸까지 채운 줄을 직접 넣어, 상세가 메모를 내보내지 않는지 본다
    psql(
      `insert into public.refunds (payment_id, amount_krw, status, settled_at, requested_by, last_error, manual_memo, manual_by, manual_at)
       select p.id, p.amount_krw, 'done', now(), a.id, '결제사 응답 시험', '메모-비공개-시험', a.id, now()
       from public.payments p, (select id from public.profiles where login_id = 'fankkuk_admin') a
       where p.order_id = '${g.orderId}' and p.kind = 'initial'`,
    );
    const d2 = (await detailAs("fankkuk_admin", g.orderNo))!;
    const refunds = d2.refunds as Record<string, unknown>[];
    expect(refunds).toHaveLength(1);
    expect(refunds[0]).toMatchObject({ status: "done", manual: true, error: "결제사 응답 시험", payment_kind: "initial" });
    expect(JSON.stringify(d2)).not.toContain("메모-비공개-시험");
    for (const x of refunds) {
      expect(Object.keys(x).sort()).toEqual(["amount_krw", "box_seq", "created_at", "error", "manual", "payment_kind", "settled_at", "status"]);
    }
    expect(JSON.stringify(d)).not.toContain("시험 사유");
  });

  it("INV-K23 (S23b): 서명 방식 — 서명이 없으면 비고, 시험용 서명은 fake, 카카오는 kakao", async () => {
    const g = await paid();
    const approval = async () => (await detailAs("fankkuk_admin", g.orderNo))!.approval as { signature: { method: string; signed_at: string } | null };
    expect((await approval()).signature).toBeNull();
    await approveRpc(g.requestId);
    expect((await approval()).signature?.method).toBe("fake");
    // 서명 기록은 고칠 수 없는 표라 시험에서만 트리거를 끄고 방식을 바꿔 본다 — 카카오 서명은 로컬에서 만들 수 없다
    psql(
      `begin; set local session_replication_role = replica; update public.approval_signatures s set method = 'kakao' from public.approval_requests r where r.request_id = s.request_id and r.order_id = '${g.orderId}'; commit;`,
    );
    expect((await approval()).signature?.method).toBe("kakao");
  });

  it("INV-K23 (S23b·S23c): 승인 취소 뒤 다시 승인 — 살아 있는 서명이 승인 구역에, 취소된 서명의 방식·입고 전·누가가 취소 기록에", async () => {
    const g = await paid();
    await approveRpc(g.requestId);
    const firstSigned = ((await detailAs("fankkuk_admin", g.orderNo))!.approval as { signature: { signed_at: string } }).signature.signed_at;
    await cancelApproval(g.requestId);
    let a = (await detailAs("fankkuk_admin", g.orderNo))!.approval as {
      state: string;
      signature: { method: string; signed_at: string } | null;
      cancellations: { phase: string; by: string; signature_method: string | null }[];
    };
    expect(a.state).toBe("waiting");
    expect(a.signature).toBeNull();
    expect(a.cancellations).toEqual([expect.objectContaining({ phase: "before_inbound", by: "creator", signature_method: "fake" })]);

    expect((await approveRpc(g.requestId)).data).toBe("approved");
    a = (await detailAs("fankkuk_admin", g.orderNo))!.approval as typeof a;
    expect(a.state).toBe("approved");
    expect(a.signature?.method).toBe("fake");
    expect(Date.parse(a.signature!.signed_at)).toBeGreaterThanOrEqual(Date.parse(firstSigned));
    expect(a.cancellations).toHaveLength(1);
  });

  it("INV-K23·K8 (S23d, 실패경로): 응답 어디에도 주소·실명·전화·서명 값·서명자·해시·거래 ID·택배사 원본·메모 칸이 없다", async () => {
    const g = await paid();
    await approveRpc(g.requestId);
    const keys = allKeys(await detailAs("fankkuk_admin", g.orderNo));
    const forbidden = [
      "address", "envelope", "ciphertext", "real_name", "name_real", "phone", "phone_number",
      "signature_value", "signed_content", "signer_id", "content_hash", "payload", "gateway_tx_id", "sign_request_id",
      "last_status", "raw", "manual_memo", "reason", "memo", "payment_key", "toss_order_id",
    ];
    for (const k of forbidden) expect(keys.has(k), k).toBe(false);
    // 칸은 정해진 것뿐 — 새 칸이 생기면 이 목록을 스펙과 함께 고친다
    expect([...keys].sort()).toEqual(
      [
        "anniversary_name", "approval", "approved_at", "amount_krw", "box_seq", "boxes", "cancellation", "cancellations", "courier",
        "creator_name", "creator_profile_id", "declared_tier", "delivered_at", "delivery", "due_at", "fan_id", "fan_nickname",
        "goods_krw", "inspected_at", "inspection", "inspection_fee_krw", "item_category", "item_kind", "kind", "measured_tier",
        "method", "missing_at", "order_no", "paid", "paid_at", "payments", "received_at", "refunds", "seq", "service_fee_krw",
        "shipped_at", "shipping_fee_krw", "signature", "signed_at", "stage", "state", "status", "summary", "waybill_no",
      ].sort(),
    );
  });

  it("INV-K23 (S23e, 실패경로): 없는 번호·꼴이 틀린 번호·팬·크리에이터 → 모두 같은 빈 결과", async () => {
    const g = await paid();
    expect(await detailAs("fankkuk_admin", "FC-ZZZZZZ9")).toBeNull();
    expect(await detailAs("fankkuk_admin", "' or 1=1 --")).toBeNull();
    expect(await detailAs("fankkuk_admin", "")).toBeNull();
    expect(await detailAs("byeolbit_fan", g.orderNo)).toBeNull();
    expect(await detailAs("haru_creator", g.orderNo)).toBeNull();
  });

  it("INV-K23 (S23f): 결제 전 주문은 요약만 — 승인·상자는 없다", async () => {
    const o = await registerTestOrder();
    const d = (await detailAs("fankkuk_admin", o.orderNo))!;
    expect(d).toEqual({ paid: false, summary: expect.objectContaining({ order_no: o.orderNo, paid_at: null }) });
  });

  it("INV-K23: 직원도 대표와 같은 상세를 본다", async () => {
    const g = await paid();
    expect(await detailAs("fankkuk_staff", g.orderNo)).toEqual(await detailAs("fankkuk_admin", g.orderNo));
  });

  it("INV-K23 (실패경로): 승인 판정 도우미는 로그인한 사람이 직접 부를 수 없다", async () => {
    const g = await paid();
    for (const login of ["fankkuk_admin", "byeolbit_fan"]) {
      const r = await (await signedInClient(login)).rpc("admin_order_approval", { p_order_id: g.orderId });
      expect(r.error).not.toBeNull();
    }
  });
});

describe("INV-K21 덧붙임: 결제·환불 목록의 크리에이터 이름", () => {
  it("INV-K21 (S21c): 새 함수는 기존 줄에 크리에이터 이름만 더한다 — 줄 수·순서·나머지 칸이 같고, 기존 함수 응답은 그대로", async () => {
    const g = await paid();
    const share = await paidShareFor(PROFILE.byeolbit);
    const admin = await signedInClient("fankkuk_admin");
    const [oldRes, newRes] = await Promise.all([admin.rpc("admin_payment_rows"), admin.rpc("admin_payment_list")]);
    expect(oldRes.error).toBeNull();
    expect(newRes.error).toBeNull();
    const oldRows = (oldRes.data ?? []) as Record<string, unknown>[];
    const newRows = (newRes.data ?? []) as Record<string, unknown>[];
    expect(newRows.map(({ creator_name: _c, ...rest }) => rest)).toEqual(oldRows);
    expect(Object.keys(oldRows[0]!)).not.toContain("creator_name");

    const gift = newRows.find((r) => r.order_no === g.orderNo)!;
    expect(gift.creator_name).toBe(psql(`select c.name from public.orders o join public.creators c on c.id = o.creator_id where o.id = '${g.orderId}'`));
    // 팬에게 보내기 줄은 보낸 사람이 크리에이터라 이름 칸이 빈다 — 줄이 실제로 있는지 먼저 본다(없으면 아래 검사가 돌지 않는다)
    const revgift = newRows.find((r) => r.order_no === share.orderNo && r.unit_kind === "revgift");
    expect(revgift).toBeDefined();
    expect(revgift!.creator_name).toBeNull();
    for (const r of newRows.filter((x) => x.unit_kind === "revgift" || x.unit_kind === "revgift_box")) expect(r.creator_name).toBeNull();
  });

  it("INV-K21 (S21c, 실패경로): 팬·크리에이터가 부르면 빈 결과", async () => {
    await paid();
    for (const login of ["byeolbit_fan", "haru_creator"]) {
      const r = await (await signedInClient(login)).rpc("admin_payment_list");
      expect(r.error).toBeNull();
      expect(r.data).toEqual([]);
    }
  });
});
