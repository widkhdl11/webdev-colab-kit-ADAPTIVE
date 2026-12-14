import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminClient, psql, signedInClient } from "./helpers";
import { PROFILE, sampleEnvelope } from "./revgift-helpers";

// 명세서 결제 카드 — 크리에이터 「지금 할 일」 (revgift-box INV-GB26, S26~S26d).
// 카드 읽기 함수(my_revgift_box_cards)가 로그인 계정이 주인인 결제 요청 선물함만, 결제 기한 전·결제 「승인 중」 없음일 때만 돌려주는지 본다.
// 시험 데이터는 결제 시험(revgift-box-settle-db)과 같은 꼴로 DB 에 바로 넣는다. 결제 기한 시간은 revgift_box_rules() 에서 읽는다.

const HARU_CREATOR = "00000000-0000-4000-b000-000000000001";
type Rules = { pay_due_hours: number };
type Card = { kind: string; box_id?: string; box_name?: string; fan_count?: number; amount_krw?: number; due_at?: string };

let rules: Rules;
let haru: SupabaseClient;
let momo: SupabaseClient;
let fan: SupabaseClient;
const admin = adminClient();

function deleteBoxes(): void {
  psql(`delete from public.revgift_boxes where creator_id = '${HARU_CREATOR}' and name = '카드 시험 선물함'`);
}

/** 하루의 결제 요청 선물함 — 신청마다 실측된 소형, 명세서는 명세서 쓰기 함수로. 발행 시각을 minutesAgo 분 전으로 */
function invoicedBox(fanIds: string[], minutesAgo = 0): { boxId: string; invoiceId: string; amount: number } {
  const boxId = psql(
    `insert into public.revgift_boxes (owner_id, creator_id, name, capacity, is_public, status, inbound_code, code_voided_at, carton_count, box_requested_at, first_received_at)
     values ('${PROFILE.haru}', '${HARU_CREATOR}', '카드 시험 선물함', 10, true, 'arrived', public.inbound_code_draw(), now(), 1, now(), now()) returning id`,
  ).split("\n")[0]!;
  const apps = fanIds.map((f) => {
    const id = psql(
      `insert into public.revgift_box_applications (box_id, fan_id, status, chosen_tier, measured_tier, measured_size_cm, measured_weight_kg, measured_at)
       values ('${boxId}', '${f}', 'measured', 'small', 'small', 90, 3, now()) returning id`,
    ).split("\n")[0]!;
    psql(`insert into pii.revgift_box_addresses (application_id, envelope, surcharge_region) values ('${id}', '${JSON.stringify(sampleEnvelope())}'::jsonb, 'none')`);
    return id;
  });
  const lines = JSON.stringify(apps.map((a) => ({ application_id: a, tier: "small", region: "none" })));
  const invoiceId = psql(`select public.revgift_box_write_invoice('${boxId}', '${lines}'::jsonb, now())`);
  const at = `now() - interval '1 minute' * ${minutesAgo}`;
  psql(`update public.revgift_boxes set status = 'invoiced', invoiced_at = ${at} where id = '${boxId}'`);
  psql(`update public.revgift_box_invoices set created_at = ${at} where id = '${invoiceId}'`);
  const amount = Number(psql(`select amount_krw from public.revgift_box_invoices where id = '${invoiceId}'`));
  return { boxId, invoiceId, amount };
}

async function cardsOf(client: SupabaseClient): Promise<Card[]> {
  const { data, error } = await client.rpc("my_revgift_box_cards");
  if (error) throw new Error(`카드 읽기 실패: ${error.code}`);
  return data as Card[];
}
const invoiceCard = (cards: Card[], boxId: string) => cards.find((c) => c.kind === "invoice" && c.box_id === boxId);

beforeAll(async () => {
  rules = JSON.parse(psql("select public.revgift_box_rules()::text")) as Rules;
  [haru, momo, fan] = await Promise.all(["haru_creator", "momo_creator", "byeolbit_fan"].map((l) => signedInClient(l)));
  deleteBoxes();
});
beforeEach(() => deleteBoxes());
afterAll(() => deleteBoxes());

describe("INV-GB26: 명세서 결제 카드 — 주인의 결제 요청 선물함, 결제 기한 전, 승인 중 없음일 때만", () => {
  it("INV-GB26 S26: 하루의 결제 요청 선물함 — 카드 한 장에 이름·팬 수·명세서 금액·결제 기한", async () => {
    const b = invoicedBox([PROFILE.byeolbit, PROFILE.gureumppang]);
    const card = invoiceCard(await cardsOf(haru), b.boxId);
    expect(card).toBeDefined();
    expect(card).toMatchObject({ box_name: "카드 시험 선물함", fan_count: 2, amount_krw: b.amount });
    const due = psql(`select to_char((invoiced_at + make_interval(hours => ${rules.pay_due_hours})) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS') from public.revgift_boxes where id = '${b.boxId}'`);
    expect(new Date(card!.due_at!).toISOString().slice(0, 19)).toBe(due);
    // 카드에는 넷 말고 다른 값(팬 닉네임·주소·구간)이 없다
    expect(Object.keys(card!).sort()).toEqual(["amount_krw", "box_id", "box_name", "created_at", "due_at", "fan_count", "id", "kind"]);
  });

  it("INV-GB26 S26b (실패경로): 모모(다른 크리에이터)와 팬은 하루의 명세서 카드를 받지 않는다", async () => {
    const b = invoicedBox([PROFILE.byeolbit]);
    expect(invoiceCard(await cardsOf(momo), b.boxId)).toBeUndefined();
    expect(invoiceCard(await cardsOf(fan), b.boxId)).toBeUndefined();
  });

  it("INV-GB26 S26c (경계): 결제 기한 1분 전에는 있고, 기한이 지나면(상태가 바뀌기 전이라도) 없다", async () => {
    const before = invoicedBox([PROFILE.byeolbit], rules.pay_due_hours * 60 - 1);
    expect(invoiceCard(await cardsOf(haru), before.boxId)).toBeDefined();
    deleteBoxes();
    const after = invoicedBox([PROFILE.byeolbit], rules.pay_due_hours * 60 + 1);
    expect(psql(`select status from public.revgift_boxes where id = '${after.boxId}'`)).toBe("invoiced");
    expect(invoiceCard(await cardsOf(haru), after.boxId)).toBeUndefined();
  });

  it("INV-GB26 S26d (실패경로): 결제가 「승인 중」이면 없고, 결제 완료(발송 중)여도 없다", async () => {
    const b = invoicedBox([PROFILE.byeolbit]);
    const started = await haru.rpc("revgift_box_start_payment", { p_box_id: b.boxId });
    expect(started.error).toBeNull();
    const order = (started.data as { toss_order_id: string }).toss_order_id;
    expect((await admin.rpc("claim_revgift_box_payment", { p_toss_order_id: order })).data).toBe(true);
    expect(invoiceCard(await cardsOf(haru), b.boxId)).toBeUndefined();

    deleteBoxes();
    const paid = invoicedBox([PROFILE.byeolbit]);
    psql(`update public.revgift_boxes set status = 'paid' where id = '${paid.boxId}'`);
    expect(invoiceCard(await cardsOf(haru), paid.boxId)).toBeUndefined();
  });
});
