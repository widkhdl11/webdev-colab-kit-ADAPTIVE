import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dispatchNotifications, type DispatchDeps } from "@/features/notification-dispatch/model/dispatch-notifications";
import type { ChannelMessage, NotificationChannel } from "@/features/notification-dispatch/api/channels";
import { formatMonthDayKo } from "@/shared/lib/format/datetime";
import { adminClient, psql, psqlError, signedInClient, testPhoneKeys } from "./helpers";
import { PROFILE, sampleEnvelope } from "./revgift-helpers";

// 선물함 결제 요청 알림 (notifications INV-N27, S27~S27d — 2026-12-14 결정 카드 fankkuk-20261214-5-d1 「추천대로」 ②).
// 명세서를 쓰고 선물함을 결제 요청(invoiced)으로 바꾸는 실제 함수(revgift_box_try_invoice)를 불러, 그 안에서 주인에게 알림 줄이 생기는지 본다.
// 꺼낼 때의 금액·기한, 보내기 직전 미납 확인, 꼭 가는 알림 판정은 DB 함수(notification_claim · notification_send_decision)를 직접 부른다.
// 결제 기한 시간은 revgift_box_rules() 에서 읽는다. 다른 세션의 줄을 지우지 않게 이 시험의 선물함·종류·하루의 설정만 지운다.

const HARU_CREATOR = "00000000-0000-4000-b000-000000000001";
const BOX_NAME = "명세서 알림 시험 선물함";
const KIND = "revgift_box_invoice";
const OUTBOX = "public.notification_outbox";
type Rules = { pay_due_hours: number };
let rules: Rules;

function cleanup(): void {
  psql(`delete from ${OUTBOX} where kind = '${KIND}'`);
  psql(`delete from public.revgift_boxes where creator_id = '${HARU_CREATOR}' and name = '${BOX_NAME}'`);
  psql(`delete from public.notification_kakao_templates where kind = '${KIND}'`);
  psql(`delete from public.notification_channel_prefs where account_id = '${PROFILE.haru}' and category = 'request'`);
  psql(`delete from public.notification_item_prefs where account_id = '${PROFILE.haru}' and item_key = '${KIND}'`);
}

/** 하루의 도착한 선물함 — 신청마다 실측된 소형·주소 한 줄, 상자 하나가 도착함. 명세서는 아직 없다 */
function arrivedBox(fanIds: string[]): string {
  const boxId = psql(
    `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status, inbound_code, code_voided_at, carton_count, box_requested_at, first_received_at)
     values ('${PROFILE.haru}', '${HARU_CREATOR}', '${BOX_NAME}', 10, true, 'arrived', public.inbound_code_draw(), now(), 1, now(), now()) returning id`,
  ).split("\n")[0]!;
  for (const f of fanIds) {
    const id = psql(
      `insert into public.revgift_box_applications (box_id, fan_id, status, chosen_tier, measured_tier, measured_size_cm, measured_weight_kg, measured_at)
       values ('${boxId}', '${f}', 'measured', 'small', 'small', 90, 3, now()) returning id`,
    ).split("\n")[0]!;
    psql(`insert into pii.revgift_box_addresses (application_id, envelope, surcharge_region) values ('${id}', '${JSON.stringify(sampleEnvelope())}'::jsonb, 'none')`);
  }
  psql(`insert into public.revgift_box_cartons (box_id) values ('${boxId}')`);
  return boxId;
}

/** 명세서를 낸다(실제 처리) — 명세서 id */
function invoice(boxId: string): string {
  const id = psql(`select public.revgift_box_try_invoice('${boxId}')`);
  expect(psql(`select status from public.revgift_boxes where id = '${boxId}'`)).toBe("invoiced");
  return id;
}

/** 그 명세서를 가리키는 줄을 「받는 아이디|통로|차례」로 */
function rowsOf(invoiceId: string): string[] {
  const out = psql(
    `select p.login_id || '|' || o.channel || '|' || o.round from ${OUTBOX} o join public.profiles p on p.id = o.account_id
     where o.kind = '${KIND}' and o.revgift_invoice_id = '${invoiceId}' order by 1`,
  );
  return out === "" ? [] : out.split("\n");
}

const emailRow = (invoiceId: string) => psql(`select id from ${OUTBOX} where kind = '${KIND}' and revgift_invoice_id = '${invoiceId}' and channel = 'email'`);

/** 이 줄만 꺼낼 차례로 두고 꺼낸다 — 다른 대기 줄은 하루 뒤로 */
function claim(id: string): { status: string; row: Record<string, unknown> | null } {
  psql(`update ${OUTBOX} set next_attempt_at = case when id = '${id}' then now() - interval '1 second' else now() + interval '1 day' end where status = 'pending'`);
  const out = psql(`select row_to_json(c)::text from public.notification_claim(1) c`);
  const row = out === "" ? null : (JSON.parse(out) as Record<string, unknown>);
  return { status: psql(`select status || coalesce('|' || error_code, '') from ${OUTBOX} where id = '${id}'`), row };
}

type Capture = NotificationChannel & { sent: ChannelMessage[] };
function capture(): Capture {
  const sent: ChannelMessage[] = [];
  return {
    sent,
    fake: false,
    async send(m) {
      sent.push(m);
      return { providerMessageId: null };
    },
    lookup: null,
  };
}
const depsWith = (email: Capture): DispatchDeps => ({
  admin: adminClient(),
  phoneKeys: testPhoneKeys,
  appOrigin: "http://127.0.0.1:3311",
  chooseChannels: () => ({ email, kakao: null }),
});

beforeAll(() => {
  rules = JSON.parse(psql("select public.revgift_box_rules()::text")) as Rules;
  cleanup();
});
beforeEach(() => cleanup());
afterAll(() => cleanup());

describe("INV-N27: 선물함 명세서가 나오면 주인에게 결제 요청 알림 한 번", () => {
  it("INV-N27 S27: 명세서가 나오면 하루에게 메일 줄 하나 — 템플릿 코드가 없어 카카오 줄은 없고, 같은 처리를 다시 돌려도 하나", () => {
    const boxId = arrivedBox([PROFILE.byeolbit, PROFILE.gureumppang]);
    const inv = invoice(boxId);
    expect(rowsOf(inv)).toEqual(["haru_creator|email|1"]);
    // 같은 처리 다시 — 이미 결제 요청이라 아무것도 하지 않는다
    expect(psql(`select coalesce(public.revgift_box_try_invoice('${boxId}')::text, 'null')`)).toBe("null");
    expect(rowsOf(inv)).toEqual(["haru_creator|email|1"]);
    // 같은 명세서·계정·통로의 줄은 둘이 될 수 없다(INV-N4 — 줄 이름에 명세서가 들어간다)
    expect(
      psqlError(`insert into ${OUTBOX} (kind, revgift_invoice_id, round, account_id, channel, event_at) values ('${KIND}', '${inv}', 1, '${PROFILE.haru}', 'email', now())`),
    ).toMatch(/notification_outbox_once/);
  });

  it("INV-N27 S27 (INV-N4): 하루의 선물함 둘에 명세서가 각각 나오면 줄도 명세서마다 하나씩", () => {
    const a = invoice(arrivedBox([PROFILE.byeolbit]));
    const b = invoice(arrivedBox([PROFILE.gureumppang]));
    expect(rowsOf(a)).toEqual(["haru_creator|email|1"]);
    expect(rowsOf(b)).toEqual(["haru_creator|email|1"]);
  });

  it("INV-N27 · INV-N7: 이 종류의 카카오 템플릿 코드가 있으면 카카오 줄도 하나 생긴다", () => {
    psql(`insert into public.notification_kakao_templates (kind, template_code) values ('${KIND}', 'KA01TP_TEST')`);
    const inv = invoice(arrivedBox([PROFILE.byeolbit]));
    expect(rowsOf(inv)).toEqual(["haru_creator|email|1", "haru_creator|kakao|1"]);
  });

  it("INV-N27 S27b (실패경로): 신청한 팬·다른 크리에이터에게는 줄이 없다 — 명세서가 나오지 않는 처리(상자를 기다리는 중)도 줄이 없다", () => {
    const inv = invoice(arrivedBox([PROFILE.byeolbit, PROFILE.gureumppang]));
    const others = psql(
      `select count(*) from ${OUTBOX} where kind = '${KIND}' and account_id in ('${PROFILE.byeolbit}', '${PROFILE.gureumppang}', '${PROFILE.momo}')`,
    );
    expect(others).toBe("0");
    expect(psql(`select count(*) from ${OUTBOX} where kind = '${KIND}' and revgift_invoice_id = '${inv}' and account_id <> '${PROFILE.haru}'`)).toBe("0");

    // 상자 둘을 말한 선물함에 하나만 왔고 기다리는 시간이 남았다 — 명세서가 나오지 않아 줄도 없다
    const waiting = arrivedBox([PROFILE.byeolbit]);
    psql(`update public.revgift_boxes set carton_count = 2 where id = '${waiting}'`);
    expect(psql(`select coalesce(public.revgift_box_try_invoice('${waiting}')::text, 'null')`)).toBe("null");
    expect(psql(`select count(*) from ${OUTBOX} o join public.revgift_box_invoices i on i.id = o.revgift_invoice_id where i.box_id = '${waiting}'`)).toBe("0");
  });

  it("INV-N27 S27a · INV-N1: 꺼낼 때 금액은 저장된 명세서 금액, 기한은 명세서 발행 + 결제 기한 시간 — 꼭 가는 알림이고 주문번호는 없다", () => {
    const boxId = arrivedBox([PROFILE.byeolbit, PROFILE.gureumppang]);
    const inv = invoice(boxId);
    const { status, row } = claim(emailRow(inv));
    expect(status).toBe("sending");
    const amount = Number(psql(`select amount_krw from public.revgift_box_invoices where id = '${inv}'`));
    expect(amount).toBeGreaterThan(0);
    const due = psql(`select to_json(invoiced_at + make_interval(hours => ${rules.pay_due_hours}))#>>'{}' from public.revgift_boxes where id = '${boxId}'`);
    expect(row).not.toBeNull();
    expect([row!.kind, row!.amount_krw, row!.must_deliver, row!.order_no]).toEqual([KIND, amount, true, null]);
    expect(new Date(String(row!.due_at)).getTime()).toBe(new Date(due).getTime());
  });

  it("INV-N27 S27a: 보내는 일꾼이 메일을 보낸다 — 금액·기한 날짜·지금 할 일 링크, 선물함 이름·팬 닉네임은 없다", async () => {
    const boxId = arrivedBox([PROFILE.byeolbit]);
    const inv = invoice(boxId);
    const id = emailRow(inv);
    psql(`update ${OUTBOX} set next_attempt_at = case when id = '${id}' then now() - interval '1 second' else now() + interval '1 day' end where status = 'pending'`);
    const email = capture();
    expect((await dispatchNotifications(depsWith(email))).ok).toBe(true);
    const mine = email.sent.filter((m) => m.outboxId === id);
    expect(mine).toHaveLength(1);
    const amount = Number(psql(`select amount_krw from public.revgift_box_invoices where id = '${inv}'`));
    const due = psql(`select to_json(invoiced_at + make_interval(hours => ${rules.pay_due_hours}))#>>'{}' from public.revgift_boxes where id = '${boxId}'`);
    expect(mine[0]!.text).toContain(`${amount.toLocaleString("ko-KR")}원`);
    expect(mine[0]!.text).toContain(formatMonthDayKo(due));
    expect(mine[0]!.text).toContain("http://127.0.0.1:3311/creator/actions");
    expect(mine[0]!.text).not.toContain(BOX_NAME);
    expect(mine[0]!.text).not.toContain("별빛");
    expect(psql(`select status from ${OUTBOX} where id = '${id}'`)).toBe("sent");
  });
});

describe("INV-N27: 보내기 직전 미납 확인 — 결제됐거나 기한이 지났거나 승인 중이면 건너뜀", () => {
  it("INV-N27 S27c (실패경로): 줄이 대기인 사이 결제가 끝나면(결제 요청 상태가 아님) 건너뜀", () => {
    const boxId = arrivedBox([PROFILE.byeolbit]);
    const id = emailRow(invoice(boxId));
    psql(`update public.revgift_boxes set status = 'paid' where id = '${boxId}'`);
    expect(claim(id).status).toBe("skipped|invoice_not_due");
  });

  it("INV-N27 S27c (경계): 결제 기한 1분 전에는 보내고, 기한이 지나면(상태가 바뀌기 전이라도) 건너뜀", () => {
    const before = arrivedBox([PROFILE.byeolbit]);
    const idBefore = emailRow(invoice(before));
    psql(`update public.revgift_boxes set invoiced_at = now() - make_interval(hours => ${rules.pay_due_hours}) + interval '1 minute' where id = '${before}'`);
    expect(claim(idBefore).status).toBe("sending");

    const after = arrivedBox([PROFILE.gureumppang]);
    const idAfter = emailRow(invoice(after));
    psql(`update public.revgift_boxes set invoiced_at = now() - make_interval(hours => ${rules.pay_due_hours}) - interval '1 minute' where id = '${after}'`);
    expect(psql(`select status from public.revgift_boxes where id = '${after}'`)).toBe("invoiced");
    expect(claim(idAfter).status).toBe("skipped|invoice_not_due");
  });

  it("INV-N27 S27c (실패경로): 결제가 「승인 중」이면 건너뜀", async () => {
    const boxId = arrivedBox([PROFILE.byeolbit]);
    const id = emailRow(invoice(boxId));
    const haru = await signedInClient("haru_creator");
    const started = await haru.rpc("revgift_box_start_payment", { p_box_id: boxId });
    expect(started.error).toBeNull();
    const order = (started.data as { toss_order_id: string }).toss_order_id;
    expect((await adminClient().rpc("claim_revgift_box_payment", { p_toss_order_id: order })).data).toBe(true);
    expect(claim(id).status).toBe("skipped|invoice_not_due");
  });
});

describe("INV-N27 · INV-N6: 꼭 가는 알림 — 크리에이터가 꺼 두어도 간다", () => {
  it("INV-N27 S27d: 「확인 요청 알림」을 「알림 받지 않기」로 두고 스위치도 끈 하루에게도 메일 줄을 보낸다", () => {
    psql(`insert into public.notification_channel_prefs (account_id, category, channel) values ('${PROFILE.haru}', 'request', 'none')`);
    // 끌 수 없는 알림의 스위치는 저장부터 막힌다 — 그 자체가 꼭 가는 알림이라는 증거
    expect(psqlError(`insert into public.notification_item_prefs (account_id, item_key, enabled) values ('${PROFILE.haru}', '${KIND}', false)`)).toMatch(
      /notification_item_prefs_offable/,
    );
    const id = emailRow(invoice(arrivedBox([PROFILE.byeolbit])));
    expect(claim(id).status).toBe("sending");
    expect(psql(`select public.notification_send_decision('${id}')`)).toBe("send");
    expect(psql(`select public.notification_kind_must_deliver('${KIND}')`)).toBe("t");
  });
});
