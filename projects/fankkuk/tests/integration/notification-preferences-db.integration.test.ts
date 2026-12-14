import { afterEach, describe, expect, it } from "vitest";
import { dispatchNotifications, type DispatchDeps } from "@/features/notification-dispatch/model/dispatch-notifications";
import type { ChannelMessage, NotificationChannel } from "@/features/notification-dispatch/api/channels";
import { NOTIFICATION_KINDS, NOTIFICATION_POLICY } from "@/entities/notification/model/delivery-policy";
import { adminClient, anonClient, deleteTestOrders, payTestOrder, psql, psqlError, registerTestOrder, SEED, signedInClient, testPhoneKeys } from "./helpers";

// 알림 수신 설정 (docs/specs/notification-preferences.md INV-NP1~NP4, req-fankkuk-20261211-1 I2·I3).
// 판정은 DB 함수 notification_send_decision 하나를 직접 부르고, 보내는 일꾼이 그 판정을 따르는지는 한 건만 본다.
// 「(manual/0047 뒤)」가 붙은 시험은 연락처 함수에서 옛 칸 확인을 뺀 supabase/manual/0047 이 적용돼야 통과한다(사람이 적용 — 적용 전에는 빨간불이 맞다).

const OUTBOX = "public.notification_outbox";
const TEMPLATES = "public.notification_kakao_templates";
const CHANNEL_PREFS = "public.notification_channel_prefs";
const ITEM_PREFS = "public.notification_item_prefs";
const FAN = SEED.fanId; // 별빛
const OTHER_FAN = SEED.otherFanId; // 달토끼
const HARU = SEED.creatorProfileId; // 하루
const HANEUL = "00000000-0000-4000-a000-000000000005"; // 하늘
const ACCOUNTS = [FAN, OTHER_FAN, HARU, HANEUL].map((a) => `'${a}'`).join(",");
const TEST_INQUIRY_PREFIX = "시험-수신설정-";

/** 끌 수 없는 알림 여덟 가지의 스위치 키(스펙 용어 「끌 수 없는 알림」 — 2026-12-14 선물함 결제 요청, notifications INV-N27) */
const LOCKED_KEYS = ["payment_done", "approval_request", "creator_check", "difference_due", "return_address", "revgift_offer", "box_missing", "revgift_box_invoice"];

afterEach(() => {
  deleteTestOrders();
  psql(`delete from public.inquiries where title like '${TEST_INQUIRY_PREFIX}%'`);
  psql(`delete from ${OUTBOX}`);
  psql(`delete from ${TEMPLATES}`);
  psql(`delete from ${CHANNEL_PREFS} where account_id in (${ACCOUNTS})`);
  psql(`delete from ${ITEM_PREFS} where account_id in (${ACCOUNTS})`);
});

function setChannel(account: string, category: string, channel: string): void {
  psql(`insert into ${CHANNEL_PREFS} (account_id, category, channel) values ('${account}', '${category}', '${channel}')
        on conflict (account_id, category) do update set channel = excluded.channel`);
}
function setItem(account: string, key: string, enabled: boolean): void {
  psql(`insert into ${ITEM_PREFS} (account_id, item_key, enabled) values ('${account}', '${key}', ${enabled})
        on conflict (account_id, item_key) do update set enabled = excluded.enabled`);
}
function template(kind: string): void {
  psql(`insert into ${TEMPLATES} (kind, template_code) values ('${kind}', 'KA01TP_TEST') on conflict do nothing`);
}

/** 사건 하나의 줄 — 통로마다. extra 는 칸 이름 → SQL 값 */
function insertRow(kind: string, account: string, channel: "email" | "kakao", extra: Record<string, string>): string {
  const cols = ["kind", "round", "account_id", "channel", "event_at", ...Object.keys(extra)];
  const vals = [`'${kind}'`, "1", `'${account}'`, `'${channel}'`, "now()", ...Object.values(extra)];
  return psql(`insert into ${OUTBOX} (${cols.join(", ")}) values (${vals.join(", ")}) returning id`).split("\n")[0]!;
}

/** 그 주문의 첫 상자에 사무실 상자 줄 — 상자 줄이 필요한 종류(답장·추가 결제)를 만들 때 */
function parcelOf(orderId: string): string {
  return (
    psql(
      `begin; set local session_replication_role = replica;
       insert into public.office_parcels (box_id, state, received_at) select b.id, 'received', now() from public.boxes b where b.order_id = '${orderId}' order by b.seq limit 1 returning id; commit;`,
    )
      .split("\n")
      .find((l) => /^[0-9a-f-]{36}$/.test(l)) ?? ""
  );
}

/** 줄을 「보내는 중」으로 꺼낸 것처럼 바꾼다 */
function claim(id: string): void {
  psql(`update ${OUTBOX} set status = 'sending', claimed_at = clock_timestamp() where id = '${id}'`);
}
const decision = (id: string): string => psql(`select public.notification_send_decision('${id}')`);
/** 꺼낸 뒤 판정 */
function decide(id: string): string {
  claim(id);
  return decision(id);
}

async function order(): Promise<{ orderId: string; orderNo: string; tossOrderId: string }> {
  return registerTestOrder(1);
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

// ── INV-NP1 — 본인만, 정해진 값만, 끌 수 없는 알림은 거부 ──────────────────

describe("알림 설정 저장 (INV-NP1)", () => {
  const save = async (login: string, channels: Record<string, unknown>, items: Record<string, unknown>) =>
    (await signedInClient(login)).rpc("save_my_notification_settings", { p_channels: channels, p_items: items });
  const rowsOf = (account: string) =>
    psql(
      `select coalesce((select string_agg(category || '=' || channel, ',' order by category) from ${CHANNEL_PREFS} where account_id = '${account}'), '') || '|' ||
              coalesce((select string_agg(item_key || '=' || enabled, ',' order by item_key) from ${ITEM_PREFS} where account_id = '${account}'), '')`,
    );

  it("INV-NP1 (S1): 저장 함수에는 계정 자리가 없다 — 별빛이 저장하면 별빛 값만 바뀌고, 다른 계정 ID 를 넣은 요청은 함수를 찾지 못해 거부된다", async () => {
    const r = await save("byeolbit_fan", { progress: "email" }, { shipped: false });
    expect(r.error).toBeNull();
    expect(rowsOf(FAN)).toBe("progress=email|shipped=false");
    expect(rowsOf(OTHER_FAN)).toBe("|");
    const withAccount = await (await signedInClient("byeolbit_fan")).rpc("save_my_notification_settings", {
      p_account_id: OTHER_FAN,
      p_channels: { progress: "none" },
      p_items: {},
    });
    expect(withAccount.error).not.toBeNull();
    expect(rowsOf(OTHER_FAN)).toBe("|");
    expect(rowsOf(FAN)).toBe("progress=email|shipped=false");
  });

  it("INV-NP1 (S1, 실패경로): 받는 방법 「sms」·모르는 묶음·모르는 키·켬/끔이 아닌 값은 거부되고 아무것도 저장되지 않는다(같은 요청의 맞는 값도)", async () => {
    for (const [channels, items] of [
      [{ progress: "sms" }, {}],
      [{ progress: "email", marketing: "email" }, {}],
      [{ progress: "email" }, { no_such_alert: false }],
      [{ progress: "email" }, { shipped: "off" }],
      [{ progress: 1 }, {}],
    ] as const) {
      const r = await save("byeolbit_fan", channels, items);
      expect([JSON.stringify([channels, items]), r.error?.code]).toEqual([JSON.stringify([channels, items]), "22023"]);
    }
    expect(rowsOf(FAN)).toBe("|");
  });

  it("INV-NP1 (S1b, 실패경로): 끌 수 없는 여덟 가지를 끄는 요청은 하나하나 거부되고(42501), 같은 요청의 다른 값도 저장되지 않는다", async () => {
    for (const key of LOCKED_KEYS) {
      const login = key === "approval_request" || key === "creator_check" || key === "revgift_box_invoice" ? "haru_creator" : "byeolbit_fan";
      const r = await save(login, { request: "email" }, { [key]: false, shipped: false });
      expect([key, r.error?.code]).toEqual([key, "42501"]);
    }
    expect(rowsOf(FAN)).toBe("|");
    expect(rowsOf(HARU)).toBe("|");
    // 켬으로 보내는 것은 받는다
    expect((await save("haru_creator", {}, { approval_request: true })).error).toBeNull();
    // DB 에 직접 넣어도 끌 수 없는 알림을 꺼 둘 수 없고, 모르는 키도 넣을 수 없다(두 번째 막)
    expect(psqlError(`insert into ${ITEM_PREFS} (account_id, item_key, enabled) values ('${HARU}', 'approval_request', false) on conflict (account_id, item_key) do update set enabled = false`)).toMatch(/notification_item_prefs_offable/);
    expect(psqlError(`insert into ${ITEM_PREFS} (account_id, item_key, enabled) values ('${HARU}', 'no_such_alert', true)`)).toMatch(/notification_item_prefs_known/);
  });

  it("INV-NP1 (S1b): 끄는 요청이 거부된 뒤 하루의 다음 승인 요청은 「보냄」 판정이다 — 확인 요청 알림을 「알림 받지 않기」로 둬도", async () => {
    expect((await save("haru_creator", { request: "none" }, { approval_request: false })).error?.code).toBe("42501");
    expect((await save("haru_creator", { request: "none" }, {})).error).toBeNull();
    const o = await order();
    await payTestOrder(o);
    const id = psql(`select id from ${OUTBOX} where order_id = '${o.orderId}' and kind = 'approval_request' and channel = 'email'`);
    expect(decide(id)).toBe("send");
  });

  it("INV-NP1 (실패경로): 로그인 키로 두 설정 표에 남의 계정 줄을 직접 넣거나 고칠 수 없다 — 넣기는 줄 0개, 고치기는 값이 그대로", async () => {
    const fan = await signedInClient("byeolbit_fan");
    const insChannel = await fan.from("notification_channel_prefs").insert({ account_id: OTHER_FAN, category: "progress", channel: "none" });
    const insItem = await fan.from("notification_item_prefs").insert({ account_id: OTHER_FAN, item_key: "shipped", enabled: false });
    expect([insChannel.error, insItem.error].every((e) => e !== null)).toBe(true);
    expect(rowsOf(OTHER_FAN)).toBe("|");
    setChannel(OTHER_FAN, "progress", "email");
    setItem(OTHER_FAN, "shipped", true);
    const updChannel = await fan.from("notification_channel_prefs").update({ channel: "none" }).eq("account_id", OTHER_FAN);
    const updItem = await fan.from("notification_item_prefs").update({ enabled: false }).eq("account_id", OTHER_FAN);
    expect([updChannel.error, updItem.error].every((e) => e !== null)).toBe(true);
    expect(rowsOf(OTHER_FAN)).toBe("progress=email|shipped=true");
  });

  it("INV-NP1 (실패경로): 로그인하지 않으면 읽기·저장 모두 거부, 내부 함수(옮기기·한 계정 읽기·판정)는 로그인 키로 부를 수 없다", async () => {
    const anon = anonClient();
    expect((await anon.rpc("save_my_notification_settings", { p_channels: {}, p_items: {} })).error).not.toBeNull();
    expect((await anon.rpc("my_notification_settings")).error).not.toBeNull();
    const fan = await signedInClient("byeolbit_fan");
    expect((await fan.rpc("notification_prefs_migrate_one", { p_account: FAN, p_kakao: false, p_email: false })).error).not.toBeNull();
    expect((await fan.rpc("notification_settings_of", { p_account: OTHER_FAN })).error).not.toBeNull();
    expect((await fan.rpc("notification_send_decision", { p_outbox_id: "00000000-0000-4000-a000-000000000099" })).error).not.toBeNull();
    expect((await adminClient().rpc("notification_prefs_migrate_one", { p_account: FAN, p_kakao: false, p_email: false })).error).not.toBeNull();
    expect(psql(`select count(*) from ${CHANNEL_PREFS} where account_id = '${FAN}'`)).toBe("0");
  });
});

// ── INV-NP4 — 읽는 함수가 끌 수 있는지·템플릿 유무를 같이 준다 ──────────────

describe("알림 설정 읽기 (INV-NP4)", () => {
  type Settings = { channels: Record<string, string>; items: { key: string; category: string; audience: string; offable: boolean; enabled: boolean; kakao_template: boolean }[] };

  it("INV-NP4 (S4): 설정이 없으면 세 묶음 kakao·모두 켬. 끌 수 없는 알림은 offable=false 로 오고, 템플릿이 있는 알림만 kakao_template", async () => {
    // 승인 요청 줄은 승인 요청·재알림·승인 대기 묶음 셋을 묶는다 — 셋 다 템플릿이 있어야 참
    for (const k of ["approval_request", "approval_reminder", "status_digest"]) template(k);
    const r = await (await signedInClient("haru_creator")).rpc("my_notification_settings");
    expect(r.error).toBeNull();
    const s = r.data as Settings;
    expect(s.channels).toEqual({ progress: "kakao", request: "kakao", trouble: "kakao" });
    expect(s.items.every((i) => i.enabled)).toBe(true);
    expect(s.items.filter((i) => !i.offable).map((i) => i.key).sort()).toEqual([...LOCKED_KEYS].sort());
    expect(s.items.filter((i) => i.kakao_template).map((i) => i.key)).toEqual(["approval_request"]);
    const approval = s.items.find((i) => i.key === "approval_request")!;
    expect([approval.category, approval.audience]).toEqual(["request", "creator"]);
  });

  it("INV-NP4 (실패경로): 여러 종류를 묶는 줄은 그 종류 전부에 템플릿이 있을 때만 kakao_template — 하나라도 없으면 거짓", async () => {
    template("approval_request");
    template("payment_canceled");
    const read = async () => ((await (await signedInClient("haru_creator")).rpc("my_notification_settings")).data as Settings).items;
    const flag = (items: Settings["items"], key: string) => items.find((i) => i.key === key)!.kakao_template;
    let items = await read();
    expect([flag(items, "approval_request"), flag(items, "payment_canceled")]).toEqual([false, false]);
    template("approval_reminder");
    template("status_digest");
    template("difference_canceled");
    items = await read();
    expect([flag(items, "approval_request"), flag(items, "payment_canceled")]).toEqual([true, true]);
  });

  it("INV-NP4: 저장한 값이 그대로 읽힌다 — 저장 함수는 저장 뒤의 설정을 돌려준다", async () => {
    const fan = await signedInClient("byeolbit_fan");
    const saved = await fan.rpc("save_my_notification_settings", { p_channels: { trouble: "none" }, p_items: { gift_reply: false } });
    expect(saved.error).toBeNull();
    const read = (await fan.rpc("my_notification_settings")).data as Settings;
    expect(saved.data).toEqual(read);
    expect(read.channels.trouble).toBe("none");
    expect(read.items.find((i) => i.key === "gift_reply")!.enabled).toBe(false);
  });

  it("INV-NP4 · INV-N6 (S6f): 종류마다 DB 의 묶음·끌 수 있는지·항상 가는지·꼭 가는 알림 판정이 앱의 목록(delivery-policy)과 같다", () => {
    const db = new Map(
      psql(
        `select k || '|' || coalesce(p.category, '-') || '|' || coalesce(p.item_key, '-') || '|' || coalesce(p.offable::text, '-') || '|' || coalesce(p.always::text, '-') || '|' || public.notification_kind_must_deliver(k)
         from unnest(array[${NOTIFICATION_KINDS.map((k) => `'${k}'`).join(",")}]) k left join lateral public.notification_kind_policy(k) p on true`,
      )
        .split("\n")
        .map((l) => [l.split("|")[0]!, l] as const),
    );
    for (const kind of NOTIFICATION_KINDS) {
      const p = NOTIFICATION_POLICY[kind];
      expect(db.get(kind)).toBe(`${kind}|${p.category ?? "-"}|${p.itemKey ?? "-"}|${p.offable}|${p.always}|${p.mustDeliver}`);
    }
    // 화면 목록(스위치 키)과 앱의 키 묶음도 같다
    const items = psql(`select string_agg(item_key || ':' || category || ':' || offable, ',' order by sort_order) from public.notification_item_catalog()`).split(",");
    const appItems = [...new Set(NOTIFICATION_KINDS.map((k) => NOTIFICATION_POLICY[k]).filter((p) => p.itemKey).map((p) => `${p.itemKey}:${p.category}:${p.offable}`))];
    expect([...items].sort()).toEqual([...appItems].sort());
  });
});

// ── INV-NP2 — 보내는 순간의 판정 ───────────────────────────────────────────

describe("보내는 순간의 판정 (INV-NP2)", () => {
  it("INV-NP2 (S2): 별빛의 선물·배송 알림 = email — 출고는 메일 줄만 보내고 카카오 줄은 건너뜀(other_channel)", async () => {
    template("shipped");
    setChannel(FAN, "progress", "email");
    const o = await order();
    const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    expect([decide(email), decide(kakao)]).toEqual(["send", "other_channel"]);
  });

  it("INV-NP2 (S2b): 선물·배송 알림 = kakao, 답장 스위치 끔 — 답장은 두 줄 모두 건너뜀(pref_off). 출고는 카카오 줄만", async () => {
    template("shipped");
    template("gift_reply");
    setItem(FAN, "gift_reply", false);
    const o = await order();
    const parcel = parcelOf(o.orderId);
    const replyEmail = insertRow("gift_reply", FAN, "email", { order_id: `'${o.orderId}'`, parcel_id: `'${parcel}'` });
    const replyKakao = insertRow("gift_reply", FAN, "kakao", { order_id: `'${o.orderId}'`, parcel_id: `'${parcel}'` });
    expect([decide(replyEmail), decide(replyKakao)]).toEqual(["pref_off", "pref_off"]);
    const shipEmail = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const shipKakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    // 메일 줄을 먼저 판정하면 카카오 줄이 아직 끝나지 않아 기다린다(INV-NP5 ④ — 2026-12-12 전에는 other_channel)
    expect([decide(shipEmail), decide(shipKakao)]).toEqual(["wait", "send"]);
  });

  it("INV-NP2 (실패경로): 끌 수 있는 알림 — 묶음이 「알림 받지 않기」면 어느 줄도 보내지 않는다", async () => {
    template("shipped");
    setChannel(FAN, "progress", "none");
    const o = await order();
    const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    expect([decide(email), decide(kakao)]).toEqual(["pref_off", "pref_off"]);
  });

  it("INV-NP2 (S2c): 문제 발생 알림 = kakao, 결제 취소 템플릿 없음 — 메일 줄을 보낸다", async () => {
    setChannel(FAN, "trouble", "kakao");
    const o = await order();
    expect(decide(insertRow("payment_canceled", FAN, "email", { order_id: `'${o.orderId}'` }))).toBe("send");
  });

  it("INV-NP2 (S2d): 확인 요청 알림 = none — 추가 결제 요청(끌 수 없음)은 템플릿이 없으면 메일로, 있으면 카카오 줄만", async () => {
    setChannel(FAN, "request", "none");
    const o = await order();
    const parcel = parcelOf(o.orderId);
    expect(decide(insertRow("difference_due", FAN, "email", { order_id: `'${o.orderId}'`, parcel_id: `'${parcel}'` }))).toBe("send");
    psql(`delete from ${OUTBOX}`);
    template("difference_due");
    const email = insertRow("difference_due", FAN, "email", { order_id: `'${o.orderId}'`, parcel_id: `'${parcel}'` });
    const kakao = insertRow("difference_due", FAN, "kakao", { order_id: `'${o.orderId}'`, parcel_id: `'${parcel}'` });
    expect([decide(email), decide(kakao)]).toEqual(["wait", "send"]); // INV-NP5 ④

  });

  it("INV-NP2 (S2e): 하루의 확인 요청 알림 = email — 승인 요청(템플릿 있음)은 메일 줄만 보낸다", async () => {
    template("approval_request");
    setChannel(HARU, "request", "email");
    const o = await order();
    await payTestOrder(o);
    const email = psql(`select id from ${OUTBOX} where order_id = '${o.orderId}' and kind = 'approval_request' and channel = 'email'`);
    const kakao = psql(`select id from ${OUTBOX} where order_id = '${o.orderId}' and kind = 'approval_request' and channel = 'kakao'`);
    expect(kakao).not.toBe("");
    expect([decide(email), decide(kakao)]).toEqual(["send", "other_channel"]);
  });

  it("INV-NP2 (S2d 확장, 실패경로): 끌 수 없는 일곱 가지 — 모든 묶음 none 이어도 「보냄」(템플릿 없음 → 메일). 끌 수 있게 바뀐 종류(승인함·결제 취소·전달 실패)는 none 이면 건너뜀", async () => {
    for (const c of ["progress", "request", "trouble"]) setChannel(FAN, c, "none");
    const o = await order();
    for (const kind of ["payment_done", "box_missing"]) {
      expect([kind, decide(insertRow(kind, FAN, "email", { order_id: `'${o.orderId}'` }))]).toEqual([kind, "send"]);
    }
    for (const kind of ["gift_approved", "payment_canceled", "gift_undelivered", "gift_pending_box", "difference_canceled"]) {
      expect([kind, decide(insertRow(kind, FAN, "email", { order_id: `'${o.orderId}'` }))]).toEqual([kind, "pref_off"]);
    }
    expect(decide(insertRow("return_address", FAN, "email", { order_id: `'${o.orderId}'`, parcel_id: `'${parcelOf(o.orderId)}'` }))).toBe("send");
  });

  it("INV-NP2 (S2f): 모든 묶음 none — 1:1 문의 답변은 템플릿이 없으니 메일로 간다(항상 가는 알림)", async () => {
    for (const c of ["progress", "request", "trouble"]) setChannel(FAN, c, "none");
    const r = await (await signedInClient("byeolbit_fan")).rpc("create_inquiry", { p_kind: "shipping", p_title: `${TEST_INQUIRY_PREFIX}배송`, p_body: "선물이 아직 안 갔어요.", p_order_no: null });
    expect(r.error).toBeNull();
    expect((await (await signedInClient("fankkuk_staff")).rpc("admin_answer_inquiry", { p_id: r.data, p_answer: "오늘 출고돼요." })).error).toBeNull();
    const id = psql(`select id from ${OUTBOX} where inquiry_id = '${r.data as string}' and channel = 'email'`);
    expect(decide(id)).toBe("send");
    // 채널 인증 안내도 설정을 보지 않는다
    expect(decide(insertRow("channel_verify", HARU, "email", {}))).toBe("send");
  });

  it("INV-NP2 (S2g, 실패경로): 출고 두 줄을 꺼낸 뒤 받는 방법을 바꾸면 판정 순간의 값을 따른다 — 한 통로가 이미 보냄이면 다른 통로는 다시 가지 않는다", async () => {
    template("shipped");
    setChannel(FAN, "progress", "email");
    const o = await order();
    const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    claim(email);
    claim(kakao);
    // 꺼낸 뒤 kakao 로 바꿈 — 꺼낼 때(email)가 아니라 지금 값(kakao)
    setChannel(FAN, "progress", "kakao");
    expect([decision(email), decision(kakao)]).toEqual(["wait", "send"]); // INV-NP5 ④ — 카카오 줄이 보내는 중이라 메일 줄은 기다림
    // 카카오 줄이 보냄으로 끝난 뒤 다시 email 로 바꿔도 메일 줄은 가지 않는다
    psql(`update ${OUTBOX} set status = 'sent', claimed_at = null, finished_at = now() where id = '${kakao}'`);
    setChannel(FAN, "progress", "email");
    expect(decision(email)).toBe("other_channel_sent");
  });

  it("INV-NP2 (S2g, 실패경로): 두 줄을 다른 연결에서 차례로 판정하고 그 사이에 받는 방법을 바꿔도 「보냄」은 정확히 하나다 — 앞 줄이 아직 보내는 중이어도", async () => {
    template("shipped");
    setChannel(FAN, "progress", "email");
    const o = await order();
    const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    claim(email);
    claim(kakao);
    const first = decision(email); // 이 줄은 아직 「보내는 중」 — 보냄으로 끝나지 않았다
    setChannel(FAN, "progress", "kakao");
    const second = decision(kakao);
    expect([first, second]).toEqual(["send", "other_channel"]);
    // 같은 줄을 다시 판정해도(다시 보낼 차례) 처음 고른 통로를 따른다
    expect([decision(email), decision(kakao)]).toEqual(["send", "other_channel"]);
  });

  it("INV-NP2 (S2g): 처음 고른 통로를 따르더라도 끄기는 판정 순간의 값이다 — 앞 줄이 다른 통로를 고른 뒤 「알림 받지 않기」로 바꾸면 남은 줄은 건너뜀", async () => {
    template("shipped");
    const o = await order();
    const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    claim(email);
    claim(kakao);
    expect(decision(email)).toBe("wait"); // INV-NP5 ④ — 카카오 줄이 보내는 중
    setChannel(FAN, "progress", "none");
    expect(decision(kakao)).toBe("pref_off");
  });

  it("INV-NP2 (실패경로): 카카오 줄을 만든 뒤 그 종류의 템플릿을 지우면 끌 수 없는 알림은 메일 줄로 간다 — 아무 데도 안 가지 않는다", async () => {
    template("payment_done");
    const o = await order();
    const email = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("payment_done", FAN, "kakao", { order_id: `'${o.orderId}'` });
    psql(`delete from ${TEMPLATES} where kind = 'payment_done'`);
    expect([decide(email), decide(kakao)]).toEqual(["send", "other_channel"]);
  });

  it("INV-NP2 (S2f): 항상 가는 알림도 템플릿이 있으면 카카오 줄만 보낸다 — 모든 묶음 email 이어도 1:1 문의 답변의 두 줄은 [other_channel, send]", async () => {
    template("inquiry_reply");
    for (const c of ["progress", "request", "trouble"]) setChannel(FAN, c, "email");
    const r = await (await signedInClient("byeolbit_fan")).rpc("create_inquiry", { p_kind: "shipping", p_title: `${TEST_INQUIRY_PREFIX}통로`, p_body: "선물이 아직 안 갔어요.", p_order_no: null });
    expect(r.error).toBeNull();
    expect((await (await signedInClient("fankkuk_staff")).rpc("admin_answer_inquiry", { p_id: r.data, p_answer: "오늘 출고돼요." })).error).toBeNull();
    const rowOf = (channel: string) => psql(`select id from ${OUTBOX} where inquiry_id = '${r.data as string}' and channel = '${channel}'`);
    const [email, kakao] = [rowOf("email"), rowOf("kakao")];
    expect(kakao).not.toBe("");
    expect([decide(email), decide(kakao)]).toEqual(["wait", "send"]); // INV-NP5 ④
  });

  it("INV-NP2 (실패경로): 「보내는 중」이 아닌 줄은 판정하지 않는다", async () => {
    const o = await order();
    const id = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    expect(decision(id)).toBe("not_claimed");
  });

  it("INV-NP2 (S2): 보내는 일꾼은 판정을 따른다 — 선물·배송 알림 email 인 별빛의 출고: 메일은 보내고 카카오 줄은 연락처를 읽지 않고 other_channel 로 건너뜀", async () => {
    template("shipped");
    setChannel(FAN, "progress", "email");
    const o = await order();
    const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    const mail = capture();
    const talk = capture();
    const deps: DispatchDeps = { admin: adminClient(), phoneKeys: testPhoneKeys, appOrigin: "http://127.0.0.1:3311", chooseChannels: () => ({ email: mail, kakao: talk }) };
    await dispatchNotifications(deps);
    expect(psql(`select status || '|' || coalesce(error_code, '') from ${OUTBOX} where id = '${email}'`)).toBe("sent|");
    expect(psql(`select status || '|' || coalesce(error_code, '') from ${OUTBOX} where id = '${kakao}'`)).toMatch(/^skipped\|other_channel(_sent)?$/); // 메일 줄을 먼저 보냈으면 other_channel_sent
    expect(mail.sent.map((m) => m.outboxId)).toEqual([email]);
    expect(talk.sent).toEqual([]);
  });

  it("INV-NP2 (manual/0047 뒤): 연락처 함수는 연락처만 내준다 — 옛 이메일 칸을 끈 별빛이 선물·배송 알림을 email 로 고르면 메일이 간다", async () => {
    const before = psql(`select notify_email from pii.account_contacts where account_id = '${FAN}'`);
    psql(`update pii.account_contacts set notify_email = false where account_id = '${FAN}'`);
    try {
      setChannel(FAN, "progress", "email");
      const o = await order();
      const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
      claim(email);
      expect(psql(`select public.notification_contact('${email}') is not null`)).toBe("t");
    } finally {
      psql(`update pii.account_contacts set notify_email = ${before === "t"} where account_id = '${FAN}'`);
    }
  });
});

// ── INV-NP5 — 알림톡이 솔라피 접수 전에 멈추면 같은 사건을 메일로 ───────────────────

/** 카카오 줄을 끝난 상태로 만든다(일꾼이 끝낸 것처럼) */
function finishKakao(id: string, status: "sent" | "skipped" | "failed", code: string | null): void {
  psql(`update ${OUTBOX} set status = '${status}', error_code = ${code ? `'${code}'` : "null"}, claimed_at = null, finished_at = now() where id = '${id}'`);
}
const stateOf = (id: string): string => psql(`select status || '|' || coalesce(error_code, '') from ${OUTBOX} where id = '${id}'`);

/** 일꾼을 두 번 돌린다 — 메일 줄이 먼저 꺼내져 기다림이 됐으면 두 번째에 다시 판정한다(2분 기다림을 앞당김) */
async function dispatchTwice(mail: Capture, talk: Capture): Promise<void> {
  const deps: DispatchDeps = { admin: adminClient(), phoneKeys: testPhoneKeys, appOrigin: "http://127.0.0.1:3311", chooseChannels: () => ({ email: mail, kakao: talk }) };
  await dispatchNotifications(deps);
  psql(`update ${OUTBOX} set next_attempt_at = now() where status = 'pending'`);
  await dispatchNotifications(deps);
}

/** 별빛의 연락처 칸을 잠시 바꾼다 — 끝나면 되돌린다. 번호 칸 넷(암호문·해시·앞자리·끝 4자리)은 함께 비워야 한다(표 제약) */
const NO_PHONE = "phone_sealed = null, phone_hash = null, phone_prefix = null, phone_last4 = null";
async function withFanContact(change: string, run: () => Promise<void>): Promise<void> {
  const cols = ["email", "phone_sealed", "phone_hash", "phone_prefix", "phone_last4"];
  const before = psql(`select ${cols.map((c) => `coalesce(${c}, '')`).join(" || '|' || ")} from pii.account_contacts where account_id = '${FAN}'`).split("|");
  psql(`update pii.account_contacts set ${change} where account_id = '${FAN}'`);
  try {
    await run();
  } finally {
    const sets = cols.map((c, i) => `${c} = ${before[i] ? `'${before[i]}'` : "null"}`).join(", ");
    psql(`update pii.account_contacts set ${sets} where account_id = '${FAN}'`);
  }
}

describe("접수 전에 멈춘 알림톡은 메일로 (INV-NP5)", () => {
  it("INV-NP5 ④ (S5c, 실패경로): 카카오 줄이 대기·보내는 중이면 메일 줄은 wait — 카카오 줄이 보냄으로 끝나면 메일 줄은 건너뜀(한 통)", async () => {
    template("payment_done");
    const o = await order();
    const email = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("payment_done", FAN, "kakao", { order_id: `'${o.orderId}'` });
    expect(decide(email)).toBe("wait"); // 카카오 줄은 대기
    claim(kakao);
    expect(decision(kakao)).toBe("send");
    expect(decision(email)).toBe("wait"); // 카카오 줄은 보내는 중
    finishKakao(kakao, "sent", null);
    expect(decision(email)).toBe("other_channel_sent");
  });

  it("INV-NP5 ② (S5·S5b·S5d): 카카오 줄이 접수 전에 멈춘 이유마다 메일 줄은 fallback — 건너뜀 넷과 다시 시도 끝 실패. 닫힌 사건·끈 알림으로 건너뛴 카카오 줄이면 메일도 보내지 않는다", async () => {
    template("payment_done");
    const o = await order();
    const cases: [string, "skipped" | "failed", string, string][] = [
      ["번호 없음", "skipped", "no_contact", "fallback"],
      ["알림톡 변수를 못 만듦", "skipped", "alimtalk_unavailable", "fallback"],
      ["본문을 못 만듦", "skipped", "body_unavailable", "fallback"],
      ["템플릿이 없어짐", "skipped", "template_missing", "fallback"],
      ["접수 거절 — 다시 시도 끝", "failed", "alimtalk_send_failed", "fallback"],
      ["번호를 못 풂 — 다시 시도 끝", "failed", "phone_unreadable", "fallback"],
      ["보내기 전에 닫힌 사건", "skipped", "request_not_waiting", "other_channel"],
      ["판정이 끈 알림이었음", "skipped", "pref_off", "other_channel"],
    ];
    const got: string[][] = [];
    for (const [label, status, code] of cases) {
      psql(`delete from ${OUTBOX}`);
      const email = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
      const kakao = insertRow("payment_done", FAN, "kakao", { order_id: `'${o.orderId}'` });
      expect(decide(kakao)).toBe("send"); // 사건이 카카오로 정해진다
      finishKakao(kakao, status, code);
      got.push([label, decide(email)]);
    }
    expect(got).toEqual(cases.map(([label, , , want]) => [label, want]));
  });

  it("INV-NP5 ⑤ (S5e, 실패경로): 메일로 돌릴 때도 판정 순간의 설정 — 카카오가 멈춘 뒤 끈 출고는 메일도 건너뜀, 끌 수 없는 결제 완료는 「알림 받지 않기」여도 메일로", async () => {
    template("shipped");
    template("payment_done");
    const o = await order();
    const shipEmail = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const shipKakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    expect(decide(shipKakao)).toBe("send");
    finishKakao(shipKakao, "skipped", "no_contact");
    setItem(FAN, "shipped", false);
    expect(decide(shipEmail)).toBe("pref_off");

    setChannel(FAN, "request", "none");
    const payEmail = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
    const payKakao = insertRow("payment_done", FAN, "kakao", { order_id: `'${o.orderId}'` });
    expect(decide(payKakao)).toBe("send");
    finishKakao(payKakao, "skipped", "alimtalk_unavailable");
    expect(decide(payEmail)).toBe("fallback");
  });

  it("INV-NP5 (S5, 일꾼): 결제 완료에 템플릿만 있고 알림톡 변수 코드가 없음 — 카카오 줄은 alimtalk_unavailable 로 끝나고 메일 한 통이 간다", async () => {
    template("payment_done");
    const o = await order();
    const email = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("payment_done", FAN, "kakao", { order_id: `'${o.orderId}'` });
    const mail = capture();
    const talk = capture();
    await dispatchTwice(mail, talk);
    expect([stateOf(kakao), stateOf(email)]).toEqual(["skipped|alimtalk_unavailable", "sent|"]);
    expect(mail.sent.map((m) => m.outboxId)).toEqual([email]);
    expect(talk.sent).toEqual([]);
  });

  it("INV-NP5 (S5b, 일꾼): 휴대전화 번호가 없는 별빛의 배송 시작 — 카카오 줄은 no_contact, 메일 한 통이 간다", async () => {
    template("shipped");
    const o = await order();
    await withFanContact(NO_PHONE, async () => {
      const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
      const kakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
      const mail = capture();
      const talk = capture();
      await dispatchTwice(mail, talk);
      expect([stateOf(kakao), stateOf(email)]).toEqual(["skipped|no_contact", "sent|"]);
      expect(mail.sent.map((m) => m.outboxId)).toEqual([email]);
      expect(talk.sent).toEqual([]);
    });
  });

  it("INV-NP5 ④ (일꾼, 실패경로): 알림톡이 정상으로 접수된 사건에는 메일이 같이 가지 않는다", async () => {
    template("shipped");
    const o = await order();
    const email = insertRow("shipped", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("shipped", FAN, "kakao", { order_id: `'${o.orderId}'` });
    const mail = capture();
    const talk = capture();
    await dispatchTwice(mail, talk);
    expect(stateOf(kakao)).toBe("sent|");
    expect(stateOf(email)).toMatch(/^skipped\|other_channel_sent$/);
    expect(talk.sent.map((m) => m.outboxId)).toEqual([kakao]);
    expect(mail.sent).toEqual([]);
  });

  it("INV-NP5 ⑥ (S5f, 일꾼): 번호도 메일 주소도 없으면 메일 줄은 건너뜀이 아니라 실패(no_contact_fallback)로 끝나 운영자 목록에 남는다", async () => {
    template("payment_done");
    const o = await order();
    await withFanContact(`${NO_PHONE}, email = null`, async () => {
      const email = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
      const kakao = insertRow("payment_done", FAN, "kakao", { order_id: `'${o.orderId}'` });
      const mail = capture();
      const talk = capture();
      await dispatchTwice(mail, talk);
      expect([stateOf(kakao), stateOf(email)]).toEqual(["skipped|no_contact", "failed|no_contact_fallback"]);
      expect(mail.sent).toEqual([]);
    });
  });

  it("INV-NP5 (실패경로): 기다림은 보낸 것이 아니라 시도 횟수를 늘리지 않고, 2분 뒤 다시 꺼낼 차례가 된다", async () => {
    template("payment_done");
    const o = await order();
    const email = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
    insertRow("payment_done", FAN, "kakao", { order_id: `'${o.orderId}'` });
    claim(email);
    const claimedAt = psql(`select claimed_at from ${OUTBOX} where id = '${email}'`);
    expect(psql(`select public.notification_finish('${email}', '${claimedAt}', 'wait')`)).toBe("pending");
    expect(
      psql(
        `select status || '|' || attempts || '|' || error_code || '|' || (claimed_at is null) || '|' || (next_attempt_at > now() + interval '1 minute') || '|' || (next_attempt_at <= now() + interval '3 minutes') from ${OUTBOX} where id = '${email}'`,
      ),
    ).toBe("pending|0|waiting_kakao|true|true|true");
  });

  it("INV-NP5 ⑥ (실패경로): 끝내기의 바로 실패는 이유 코드가 없으면 거부하고, 있으면 다시 시도 없이 끝난 시각과 함께 실패로 끝낸다", async () => {
    const o = await order();
    const email = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
    claim(email);
    const claimedAt = psql(`select claimed_at from ${OUTBOX} where id = '${email}'`);
    expect(psqlError(`select public.notification_finish('${email}', '${claimedAt}', 'failed')`)).toMatch(/실패 이유 코드가 없다/);
    expect(psql(`select public.notification_finish('${email}', '${claimedAt}', 'failed', null, 'no_contact_fallback')`)).toBe("failed");
    expect(psql(`select status || '|' || attempts || '|' || error_code || '|' || (finished_at is not null) from ${OUTBOX} where id = '${email}'`)).toBe("failed|0|no_contact_fallback|true");
  });

  it("INV-NP5 (실패경로): 사건이 카카오로 정해진 뒤 카카오 줄이 사라졌으면 메일 줄을 보낸다 — 아무 데도 안 가지 않는다", async () => {
    template("payment_done");
    const o = await order();
    const email = insertRow("payment_done", FAN, "email", { order_id: `'${o.orderId}'` });
    const kakao = insertRow("payment_done", FAN, "kakao", { order_id: `'${o.orderId}'` });
    expect(decide(email)).toBe("wait"); // 이 판정이 사건의 통로를 카카오로 적는다
    psql(`delete from ${OUTBOX} where id = '${kakao}'`);
    expect(decision(email)).toBe("fallback");
  });
});

// ── INV-NP3 — 옛 설정 옮기기 ───────────────────────────────────────────────

describe("옛 설정 옮기기 (INV-NP3)", () => {
  const migrate = (account: string, kakao: boolean, email: boolean) => psql(`select public.notification_prefs_migrate_one('${account}', ${kakao}, ${email})`);
  const channelsOf = (account: string) =>
    psql(`select coalesce(string_agg(category || '=' || channel, ',' order by category), '') from ${CHANNEL_PREFS} where account_id = '${account}'`);

  it("INV-NP3 (S3): 둘 다 켬 · 카카오만 · 이메일만 · 둘 다 끔 → kakao(줄 없음) · kakao(줄 없음) · 세 묶음 email · 세 묶음 none. 다시 돌려도 같다", () => {
    const run = () => [migrate(FAN, true, true), migrate(OTHER_FAN, true, false), migrate(HARU, false, true), migrate(HANEUL, false, false)];
    const first = run();
    expect(first).toEqual(["default", "default", "email", "none"]);
    const after = [FAN, OTHER_FAN, HARU, HANEUL].map(channelsOf);
    expect(after).toEqual(["", "", "progress=email,request=email,trouble=email", "progress=none,request=none,trouble=none"]);
    expect(run()).toEqual(["default", "default", "kept", "kept"]);
    expect([FAN, OTHER_FAN, HARU, HANEUL].map(channelsOf)).toEqual(after);
  });

  it("INV-NP3 (S3b, 실패경로): 옮긴 뒤 이메일만이던 하루가 kakao 로 저장 → 옮기기를 다시 돌려도 kakao 가 남는다. 스위치만 저장한 회원도 건드리지 않는다", async () => {
    expect(migrate(HARU, false, true)).toBe("email");
    const r = await (await signedInClient("haru_creator")).rpc("save_my_notification_settings", { p_channels: { progress: "kakao", request: "kakao", trouble: "kakao" }, p_items: {} });
    expect(r.error).toBeNull();
    expect(migrate(HARU, false, true)).toBe("kept");
    expect(channelsOf(HARU)).toBe("progress=kakao,request=kakao,trouble=kakao");
    // 스위치만 저장한 별빛(옛 설정 둘 다 끔) — 받는 방법 줄을 새로 만들지 않는다
    expect((await (await signedInClient("byeolbit_fan")).rpc("save_my_notification_settings", { p_channels: {}, p_items: { gift_reply: false } })).error).toBeNull();
    expect(migrate(FAN, false, false)).toBe("kept");
    expect(channelsOf(FAN)).toBe("");
  });

  it("INV-NP3 (실패경로): 옮길 값이 비면 거부한다", () => {
    expect(psqlError(`select public.notification_prefs_migrate_one('${FAN}', null, true)`)).toMatch(/옮길 값이 비었다/);
  });
});
