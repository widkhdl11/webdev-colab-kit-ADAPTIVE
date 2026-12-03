import { decryptPhone, encryptPhone, phoneBundle, phoneHash, phoneParts, readPhoneKeys, type PhoneKeys } from "@/shared/api/phone-crypto/phone-crypto";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { checkPhoneCode, startPhoneVerification } from "@/features/signup/model/phone-verification";
import { checkCreatorSign, startCreatorSign } from "@/features/signup/model/creator-sign";
import { chooseApprovalSigner } from "@/shared/api/approval-signer/signer";
import { readPhoneCodeSecret } from "@/shared/api/phone-verifier/verifier";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// 통합 테스트 공용 도구. 주소·키는 setup-env 가 로컬 Supabase 에서 읽어 둔다.

const url = () => process.env.FK_TEST_API_URL ?? "";
const anonKey = () => process.env.FK_TEST_ANON_KEY ?? "";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } } as const;

/** 앱 서버 키(Supabase 비밀 키) 클라이언트. */
export function adminClient(): SupabaseClient {
  return createClient(url(), process.env.FK_TEST_SERVICE_KEY ?? "", noSession);
}

/** 로그인하지 않은 브라우저 키 클라이언트. */
export function anonClient(): SupabaseClient {
  return createClient(url(), anonKey(), noSession);
}

/** seed.sql 의 시험 계정으로 로그인한 클라이언트. */
export async function signedInClient(loginId: string): Promise<SupabaseClient> {
  const client = createClient(url(), anonKey(), noSession);
  const { error } = await client.auth.signInWithPassword({ email: `${loginId}@fankkuk.test`, password: "fankkuk-local-1234" });
  if (error) throw new Error(`시험 계정 로그인 실패: ${loginId}`);
  return client;
}

/** DB 소유자(postgres)로 SQL 을 직접 실행한다 — 앱 서버 키로는 만들 수 없는 상태를 준비할 때만. */
export function psql(sql: string): string {
  return execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_fankkuk", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-c", sql],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

/**
 * 다른 연결에서 행 잠금을 잡고 seconds 동안 쥐고 있는다. 잠금을 잡은 뒤에야 돌아오고,
 * 돌려준 `released` 는 잠금이 풀릴 때 끝난다. (Promise 를 그대로 돌려주면 async 함수가 그것을 풀어
 * 기다려 버려서, 잠금이 풀린 뒤에야 돌아온다 — 객체로 감싸는 이유다.) 동시 요청 시험이 「운 좋게 앞뒤로 와서」 통과하지 않게,
 * 요청들을 이 잠금 뒤에 줄 세워 확실히 겹치게 만든다.
 */
export async function holdRowLock(lockSql: string, seconds: number): Promise<{ released: Promise<void> }> {
  const marker = `hold_row_lock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const sql = `begin; ${lockSql}; select pg_sleep(${seconds}) as ${marker}; commit;`;
  const child = spawn("docker", ["exec", "-i", "supabase_db_fankkuk", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-c", sql], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  const done = new Promise<void>((resolve, reject) => {
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`holdRowLock 실패 (${code})`))));
  });
  // 잠금 다음 문장(pg_sleep)이 돌기 시작했으면 잠금은 잡힌 것이다
  for (let i = 0; i < 100; i++) {
    const n = psql(`select count(*) from pg_stat_activity where state = 'active' and query like '%as ${marker}%' and pid <> pg_backend_pid()`);
    if (n === "1") return { released: done };
    await new Promise((r) => setTimeout(r, 50));
  }
  child.kill();
  throw new Error("holdRowLock: 잠금을 잡지 못했다");
}

/** psql 실행이 오류로 끝나면 그 메시지를, 성공하면 null 을 돌려준다. */
export function psqlError(sql: string): string | null {
  try {
    psql(sql);
    return null;
  } catch (e) {
    const err = e as { stderr?: string };
    return err.stderr ?? String(e);
  }
}

/** 시험이 만드는 주문의 물건 이름. 시드 주문은 이 이름을 쓰지 않는다 — 정리할 때 이것으로 가려낸다. */
export const TEST_ITEM_KINDS = ["시험 선물", "통합 시험 선물"] as const;

/**
 * 사람이 화면에서 확인하려고 만든 계정 — 아이디가 qa_ 로 시작하는 계정과 widkhdl12.
 * 이 계정이 보내거나 받은 주문과 가입 경로 기록은 시험 정리가 같이 지운다(2026-10-30 사용자 지시 — 남겨 두면
 * 「시드 주문 수」「가입 경로 집계」 시험이 흔들린다). 계정 자체는 남긴다 — 다시 로그인해 확인할 수 있게.
 * 새 확인용 계정은 아이디를 qa_ 로 시작한다.
 */
// LIKE 의 _ 는 「아무 글자 하나」라 백슬래시로 글자 그대로의 밑줄로 만든다(SQL 에 \_ 가 들어가야 한다)
export const MANUAL_CHECK_PROFILES_SQL = "select id from public.profiles where login_id like 'qa\\_%' or login_id = 'widkhdl12'";

/**
 * 시험이 만든 주문을 딸린 상자·결제·승인 요청·열람 기록까지 한 트랜잭션으로 지운다.
 * 열람 기록은 DB 가 수정·삭제를 막아 두었으므로(INV-P7) 그 한 줄만 트리거를 끄고 지운다.
 * 로컬 컨테이너에만 붙는 psql 로 실행하므로 호스팅 DB 에는 닿지 않는다.
 */
// session-login INV-L9(2026-10-07): 보내는 사람이 받는 크리에이터를 팔로우해야 등록된다.
// 시험 주문을 만들기 전에 그 쌍의 팔로우를 깔아 두고(없을 때만), 시험이 깐 것만 기억해 deleteTestOrders 가 같이 지운다 — 시드 팔로우는 건드리지 않는다.
const testFollows = new Set<string>();

/** 보내는 사람 → 받는 크리에이터 팔로우가 없으면 시험용으로 깐다. */
export function followForTest(senderId: string, creatorId: string): void {
  const inserted = psql(
    `insert into public.follows (fan_id, creator_id) values ('${senderId}', '${creatorId}') on conflict do nothing returning 1`,
  );
  // 이미 있으면 「INSERT 0 0」만, 새로 깔았으면 첫 줄이 RETURNING 의 1
  if (inserted.split("\n")[0] === "1") testFollows.add(`${senderId}|${creatorId}`);
}

/** followForTest 가 깐 팔로우만 지운다. */
export function deleteTestFollows(): void {
  for (const pair of testFollows) {
    const [senderId, creatorId] = pair.split("|");
    psql(`delete from public.follows where fan_id = '${senderId}' and creator_id = '${creatorId}'`);
  }
  testFollows.clear();
}

/**
 * 지금 대기 중인 요청(시드의 오래된 대기 요청 — 하루에게 간 FC-F6QW0 등)마다 승인 재알림 두 차례 줄을 25시간 전에 만든 것으로 넣어 둔다.
 * 재알림은 크리에이터마다 24시간에 한 통이고 가장 빨리 반려될 건부터 뽑으므로(notification-batching INV-NB2, 2026-11-19),
 * 이것 없이 시험 주문을 72시간 전으로 당기면 시드 건이 대신 뽑혀 시험 주문의 재알림이 생기지 않는다.
 * 자동 처리로 만들지 않고 직접 넣는 이유: 시험이 막 연 승인 요청 창이 시드 건의 재알림 시각을 덮어 그때는 만들어지지 않고,
 * 시험이 창을 72시간 전으로 당긴 뒤에야 뽑힌다. **시험 주문을 결제하기 전에** 부른다 — 그 뒤에 부르면 시험 주문 몫도 들어간다.
 * 줄은 각 파일의 정리 단계가 지운다.
 */
export function settleSeedReminders(): void {
  psql(`
    insert into public.notification_outbox (kind, order_id, approval_request_id, round, account_id, channel, event_at, created_at)
    select 'approval_reminder', o.id, r.id, k.round, c.profile_id, 'email', now() - interval '25 hours', now() - interval '25 hours'
    from public.approval_requests r
    join public.orders o on o.id = r.order_id
    join public.creators c on c.id = o.creator_id
    cross join (values (1::smallint), (2::smallint)) as k (round)
    where public.approval_request_open(r.id) and c.profile_id is not null
    on conflict do nothing;`);
}

export function deleteTestOrders(): void {
  deleteTestFollows();
  const kinds = TEST_ITEM_KINDS.map((k) => `'${k}'`).join(", ");
  const manual = MANUAL_CHECK_PROFILES_SQL;
  const ids = `select id from public.orders where item_kind in (${kinds}) or fan_id in (${manual}) or creator_id in (select id from public.creators where profile_id in (${manual}))`;
  psql(
    [
      "begin;",
      "set local session_replication_role = replica;",
      // 돌려줌 줄이 열람 기록 줄을 가리키므로 먼저 지운다 — replica 에서는 외래 키 검사가 꺼진다(INV-P15)
      `delete from public.decrypt_releases where opened_log_id in (select id from public.decrypt_log where order_id in (${ids}));`,
      `delete from public.decrypt_log where order_id in (${ids});`,
      // 사무실 작업 기록(검수·파쇄·라벨)은 추가만 되는 표라 같은 자리에서 지운다(INV-W4·W8)
      ...officeRowsDelete(`select id from public.boxes where order_id in (${ids})`, "box_id"),
      // 물품 보관소 확인 요청(INV-C13)이 고른 시험 상자 — 상자 작업 줄이 없는 상자도 있다. 표가 있을 때만
      `do $$ begin if to_regclass('public.office_storage_claims') is not null then delete from public.office_storage_claims where box_id in (select id from public.boxes where order_id in (${ids})); end if; end $$;`,
      // 승인 서명도 추가만 되는 표다(approval-signature INV-S12)
      `delete from public.approval_signatures where request_id in (select request_id from public.approval_requests where order_id in (${ids}));`,
      "set local session_replication_role = origin;",
      `delete from public.approval_requests where order_id in (${ids});`,
      `delete from public.refunds where payment_id in (select id from public.payments where order_id in (${ids}));`,
      `delete from public.payments where order_id in (${ids});`,
      `delete from public.orders where id in (${ids});`,
      // 승인 요청 10분 창·바로 받기 설정(notification-batching INV-NB1·NB5) — 남겨 두면 다음 시험의 첫 결제가 열린 창에 쌓이거나 설정이 이어진다. 시드에는 둘 다 없다
      "do $$ begin if to_regclass('public.approval_notice_windows') is not null then delete from public.approval_notice_windows; delete from public.notification_preferences; end if; end $$;",
      "commit;",
    ].join(" "),
  );
  clearWaybillAttempts();
}

/**
 * 송장번호 등록 시도 기록(계정마다 24시간 10번 — inbound-address-code INV-C10 과 같은 방식)을 지운다.
 * 남겨 두면 같은 시드 계정으로 송장번호를 넣는 다음 시험이 한도에 걸린다. 로컬 DB 에만 붙는다.
 */
export function clearWaybillAttempts(): void {
  psql("delete from public.office_waybill_attempts");
}

/** 상자(또는 몫) id 목록에 딸린 사무실 작업 줄을 지우는 문장들. replica 역할 안에서 부른다 — 외래 키 연쇄 삭제가 꺼지므로 자식부터 지운다. */
export function officeRowsDelete(unitIds: string, column: "box_id" | "share_id"): string[] {
  const parcels = `select id from public.office_parcels where ${column} in (${unitIds})`;
  return [
    `delete from public.office_inspections where parcel_id in (${parcels});`,
    `delete from public.office_envelope_shreds where parcel_id in (${parcels});`,
    // 반송 주소(office-workflow INV-W15·address-protection INV-P18) — 처분 기록·반송 주소 열람 기록·돌려줌·지운 기록(추가만)과 상자 복사본(pii).
    // 표가 아직 없을 때(구현 전 빨간불·manual/0020 적용 전)도 정리가 멈추지 않게 표가 있을 때만
    `do $$ begin if to_regclass('public.office_disposals') is not null then delete from public.office_disposals where parcel_id in (${parcels}); end if; end $$;`,
    `do $$ begin if to_regclass('public.return_decrypt_releases') is not null then delete from public.return_decrypt_releases where parcel_id in (${parcels}); end if; end $$;`,
    `do $$ begin if to_regclass('public.return_decrypt_log') is not null then delete from public.return_decrypt_log where parcel_id in (${parcels}); end if; end $$;`,
    `do $$ begin if to_regclass('public.return_address_events') is not null then delete from public.return_address_events where parcel_id in (${parcels}); end if; end $$;`,
    `do $$ begin if to_regclass('pii.return_addresses') is not null then delete from pii.return_addresses where parcel_id in (${parcels}); end if; end $$;`,
    `delete from public.office_hold_alerts where parcel_id in (${parcels});`,
    // 경찰 인계 기록(office-workflow INV-W14, 추가만) — 표가 아직 없을 때(구현 전 빨간불)도 정리가 멈추지 않게 표가 있을 때만
    `do $$ begin if to_regclass('public.office_police_handovers') is not null then delete from public.office_police_handovers where parcel_id in (${parcels}); end if; end $$;`,
    // 크리에이터 확인 줄(2026-10-12 (2) D3 ②) — 표가 아직 없을 때(구현 전 빨간불)도 정리가 멈추지 않게 표가 있을 때만
    // 크리에이터 고르기·취소 기록(office-workflow INV-W13, 추가만) — 확인 줄보다 먼저, 표가 있을 때만
    `do $$ begin if to_regclass('public.office_creator_check_events') is not null then delete from public.office_creator_check_events where parcel_id in (${parcels}); end if; end $$;`,
    `do $$ begin if to_regclass('public.office_creator_checks') is not null then delete from public.office_creator_checks where parcel_id in (${parcels}); end if; end $$;`,
    // 운영자 몫 옮기기 기록(inbound-address-code INV-C11, 추가만) — 표가 있을 때만
    `do $$ begin if to_regclass('public.office_share_moves') is not null then delete from public.office_share_moves where parcel_id in (${parcels}); end if; end $$;`,
    `delete from public.office_label_pending where parcel_id in (${parcels});`,
    // 운영자 잇기 기록(inbound-address-code INV-C12, 추가만) — 표가 아직 없을 때도 정리가 멈추지 않게 표가 있을 때만
    `do $$ begin if to_regclass('public.office_held_links') is not null then delete from public.office_held_links where parcel_id in (${parcels}); end if; end $$;`,
    // 코드 없이 온 상자 알림 줄(notifications INV-N21)은 보류 줄을 가리킨다 — replica 에서는 연쇄 삭제가 꺼지므로 먼저 지운다
    `delete from public.notification_outbox where unmatched_id in (select id from public.office_unmatched where matched_parcel_id in (${parcels}));`,
    // 물품 보관소 확인 요청·포장 모양 수정 기록(inbound-address-code INV-C13) — 이어진 보류 줄과 그 상자를 고른 요청. 표가 있을 때만
    `do $$ begin if to_regclass('public.office_storage_claims') is not null then delete from public.office_storage_claims where unmatched_id in (select id from public.office_unmatched where matched_parcel_id in (${parcels})) or box_id in (select box_id from public.office_parcels where id in (${parcels})); end if; end $$;`,
    `do $$ begin if to_regclass('public.office_unmatched_look_edits') is not null then delete from public.office_unmatched_look_edits where unmatched_id in (select id from public.office_unmatched where matched_parcel_id in (${parcels})); end if; end $$;`,
    // 전화번호 뒤 4자리(pii, manual/0023) — replica 에서는 연쇄 삭제가 꺼지므로 먼저. 표가 있을 때만
    `do $$ begin if to_regclass('pii.unmatched_phone_last4') is not null then delete from pii.unmatched_phone_last4 where unmatched_id in (select id from public.office_unmatched where matched_parcel_id in (${parcels})); end if; end $$;`,
    `delete from public.office_unmatched where matched_parcel_id in (${parcels});`,
    // 상자별 받는 주소(inbound-address-code): 「제가 보낸 게 아니에요」 기록(추가만)·상자 도착 알림 줄(역조공은 주문 줄이 없다)
    `delete from public.office_not_mine_reports where parcel_id in (${parcels});`,
    `delete from public.notification_outbox where parcel_id in (${parcels});`,
    `update public.inbound_codes set first_parcel_id = null where first_parcel_id in (${parcels});`,
    // 배송 조회 줄(delivery-status INV-DS12 — 송장번호가 저장되면 생긴다). replica 에서는 연쇄 삭제가 꺼지므로 먼저 지운다. 표가 있을 때만
    `do $$ begin if to_regclass('public.delivery_trackings') is not null then delete from public.delivery_trackings where parcel_id in (${parcels}); end if; end $$;`,
    `delete from public.office_parcels where ${column} in (${unitIds});`,
  ];
}

/** 가입 시험이 쓰는 아이디 앞머리와 휴대폰 번호 앞자리. 시드 계정은 이 꼴을 쓰지 않는다. */
export const TEST_SIGNUP_ID_PREFIX = "it_";
export const TEST_SIGNUP_PHONE_PREFIX = "0109000";

/** 가입 시험이 만든 계정(로그인 정보 → 프로필·연락처·약관 동의가 따라 지워진다)과 본인 확인 기록을 지운다. */
export function deleteTestSignups(): void {
  psql(
    [
      `delete from auth.users where email like '${TEST_SIGNUP_ID_PREFIX.replace("_", "\\_")}%@login.fankkuk.invalid';`,
      // 확인 기록에는 번호 대신 번호 해시만 있다(INV-U18) — 시험 번호 앞자리의 번호 만 개를 서버와 같은 키·방식(HMAC-SHA256)으로 DB 안에서 해시해 지운다
      `delete from pii.phone_verifications where phone_hash in (select encode(extensions.hmac(convert_to('fankkuk.phone.v1:${TEST_SIGNUP_PHONE_PREFIX}' || lpad(i::text, 4, '0'), 'UTF8'), decode('${testPhoneKeys().hashKey.toString("base64")}', 'base64'), 'sha256'), 'hex') from generate_series(0, 9999) i);`,
      // 가입 서명 요청(signup INV-U19, manual/0037) — 표가 있을 때만(0037 적용 전에도 정리가 멈추지 않게)
      `do $$ begin if to_regclass('pii.signup_sign_requests') is not null then delete from pii.signup_sign_requests where phone_hash in (select encode(extensions.hmac(convert_to('fankkuk.phone.v1:${TEST_SIGNUP_PHONE_PREFIX}' || lpad(i::text, 4, '0'), 'UTF8'), decode('${testPhoneKeys().hashKey.toString("base64")}', 'base64'), 'sha256'), 'hex') from generate_series(0, 9999) i); end if; end $$;`,
    ].join(" "),
  );
}

/**
 * 시험이 만든 팬 차단 줄을 지운다(decline-block). 시드에는 차단이 없다 — 남겨 두면 별빛 → 하루 등록을 쓰는 다른 시험이 막힌다.
 * 차단 표가 아직 없을 때(구현 전 빨간불 확인)도 정리 단계가 멈추지 않게 표가 있을 때만 지운다.
 */
export function deleteTestBlocks(): void {
  psql("do $$ begin if to_regclass('public.creator_blocks') is not null then delete from public.creator_blocks; end if; end $$;");
}

export function countTestOrders(): number {
  const kinds = TEST_ITEM_KINDS.map((k) => `'${k}'`).join(", ");
  const manual = MANUAL_CHECK_PROFILES_SQL;
  return Number(
    psql(`select count(*) from public.orders where item_kind in (${kinds}) or fan_id in (${manual}) or creator_id in (select id from public.creators where profile_id in (${manual}));`),
  );
}

export const SEED = {
  fanId: "00000000-0000-4000-a000-000000000001", // 별빛
  otherFanId: "00000000-0000-4000-a000-000000000002", // 달토끼
  creatorProfileId: "00000000-0000-4000-a000-000000000011", // 하루
  haruCreatorId: "00000000-0000-4000-b000-000000000001",
} as const;

function randomCode(n: number): string {
  const alphabet = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => alphabet[b % alphabet.length]).join("");
}

/** 시험마다 새 주문을 만든다 — 결제 대기 상태. 소형 상자 n 개. 보내는 사람·받는 크리에이터를 안 주면 별빛 → 하루. */
export async function registerTestOrder(
  boxCount = 1,
  who: { senderId?: string; creatorId?: string } = {},
): Promise<{ orderId: string; orderNo: string; tossOrderId: string }> {
  const orderNo = `FC-T${randomCode(6)}`;
  const tossOrderId = `pay_test_${randomCode(12).toLowerCase()}`;
  followForTest(who.senderId ?? SEED.fanId, who.creatorId ?? SEED.haruCreatorId);
  const { data, error } = await adminClient().rpc("register_order", {
    p_fan_id: who.senderId ?? SEED.fanId,
    p_creator_id: who.creatorId ?? SEED.haruCreatorId,
    p_order_no: orderNo,
    p_item_kind: "시험 선물",
    p_has_electronics_or_metal: false,
    p_tiers: Array<string>(boxCount).fill("small"),
    p_toss_order_id: tossOrderId,
    p_goods_krw: 0,
    p_service_fee_krw: 1400 * boxCount,
    p_inspection_fee_krw: 1500 * boxCount,
    p_shipping_fee_krw: 4000 * boxCount,
    p_amount_krw: 6900 * boxCount,
  });
  if (error) throw new Error(`register_order 실패: ${error.message}`);
  return { orderId: data as string, orderNo, tossOrderId };
}

export function requestIdFor(orderNo: string): string {
  return `apr_${orderNo.replaceAll("-", "")}`;
}

/**
 * 결제를 끝내고 승인 요청까지 만든다(settle_payment done).
 * 같은 크리에이터에게 연달아 결제하면 10분 창 하나로 묶여 첫 결제만 승인 요청 줄이 생긴다(notification-batching INV-NB1).
 * 창을 보는 시험이 아니면 결제마다 승인 요청 줄이 생기도록 결제 전에 그 크리에이터의 창을 비운다 — 창을 보는 시험은 keepApprovalWindow.
 */
export async function payTestOrder(o: { orderNo: string; tossOrderId: string }, opts: { keepApprovalWindow?: boolean } = {}): Promise<string> {
  if (!opts.keepApprovalWindow) {
    psql(
      `do $$ begin if to_regclass('public.approval_notice_windows') is not null then delete from public.approval_notice_windows w using public.orders o join public.creators c on c.id = o.creator_id where o.order_no = '${o.orderNo}' and w.account_id = c.profile_id; end if; end $$;`,
    );
  }
  const requestId = requestIdFor(o.orderNo);
  const at = new Date().toISOString();
  const { error } = await adminClient().rpc("settle_payment", {
    p_toss_order_id: o.tossOrderId,
    p_status: "done",
    p_payment_key: `pk_${o.tossOrderId}`,
    p_request_id: requestId,
    p_payload: `fankkuk-approval:v1|req=${requestId}|order=${o.orderNo}|at=${at}|fan=${"0".repeat(64)}`,
    p_requested_at: at,
  });
  if (error) throw new Error(`settle_payment 실패: ${error.message}`);
  return requestId;
}

/**
 * 그 계정의 「바로 받기」를 켠다 — 상태 알림 다섯(상자 도착·출고·배송중·수령·답장)이 하루 묶음 대신 사건마다 줄로 생긴다(notification-batching INV-NB5 ①).
 * 사건 알림 줄을 보는 시험이 쓴다. deleteTestOrders 가 설정을 지운다.
 */
export function instantNotices(accountId: string): void {
  psql(`insert into public.notification_preferences (account_id, instant) values ('${accountId}', true) on conflict (account_id) do update set instant = true`);
}

/** 시험 서명 연결의 자리 표시 봉투 iv — 「it-sig-link1」. */
export const DUMMY_LINK_IV = Buffer.from("it-sig-link1").toString("base64");

/** 시험용 연결 도장 — 게이트웨이 도장과 같은 꼴(base64url 43자). DB 는 꼴만 보고, 값이 맞는지는 게이트웨이가 본다(approval-signature INV-S16) */
export function testLinkAttestation(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
}

/**
 * 승인 서명을 연결하지 않은 크리에이터 앞 주문은 DB 가 거부한다(approval-signature INV-S16, manual/0027).
 * 시험이 새로 만든 크리에이터에게 주문을 보내려면 시험 서명(fake)으로 연결해 둔다. 표가 없는 DB(0027 적용 전)에서는 아무것도 안 한다.
 * manual/0041 뒤에는 도장 없는 연결은 미연결이라(S16f) 연결 요청 ID·시험용 도장을 같이 적는다 — 이미 도장 없는 줄이 있으면 도장을 채운다.
 */
export function linkTestSignature(creatorId: string): void {
  const b64 = (n: number) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString("base64");
  const envelope = JSON.stringify({ v: 1, alg: "RSA-OAEP-256+A256GCM", wrappedKey: b64(256), iv: DUMMY_LINK_IV, ciphertext: b64(40) });
  const stamp = testLinkAttestation();
  psql(
    `do $$ begin
       if to_regclass('pii.signature_links') is null then return; end if;
       if exists (select 1 from information_schema.columns where table_schema = 'pii' and table_name = 'signature_links' and column_name = 'attestation') then
         execute format('insert into pii.signature_links (creator_id, envelope, method, link_request_id, attestation) values (%L, %L::jsonb, ''fake'', gen_random_uuid(), %L)
                         on conflict (creator_id) do update set link_request_id = coalesce(pii.signature_links.link_request_id, excluded.link_request_id),
                                                               attestation = coalesce(pii.signature_links.attestation, excluded.attestation)',
                        '${creatorId}', '${envelope}', '${stamp}');
       else
         insert into pii.signature_links (creator_id, envelope, method) values ('${creatorId}', '${envelope}'::jsonb, 'fake') on conflict (creator_id) do nothing;
       end if;
     end $$;`,
  );
}

/** 연결 기록을 도장 없는 줄(manual/0041 전 기록)로 만든다 — S16f 시험용. 줄이 없으면 시험용 봉투로 만든다. */
export function linkTestSignatureWithoutStamp(creatorId: string): void {
  linkTestSignature(creatorId);
  psql(`update pii.signature_links set link_request_id = null, attestation = null where creator_id = '${creatorId}'`);
}

/**
 * 시험 준비용 — 서명 검증을 마친 것처럼 크리에이터 주소 칸에 바로 쓴다(manual/0040 의 내부 함수 pii.write_creator_address — 서비스 키로는 못 부르고
 * 슈퍼유저 psql 로만 부른다). 기록 줄은 방식 fake·임의 요청 ID 로 남는다. 저장 흐름 자체(서명 요청 → 결과 → 저장)는 creator-address-sign-db 가 본다.
 */
export function seedCreatorAddress(creatorId: string, actorId: string, envelope: unknown, label = "home", region = "none"): void {
  const env = JSON.stringify(envelope).replace(/'/g, "''");
  psql(`select pii.write_creator_address('${creatorId}'::uuid, '${actorId}'::uuid, '${env}'::jsonb, '${label}', '${region}', 'fake', gen_random_uuid())`);
}

/** linkTestSignature 의 줄을 지운다 — 크리에이터 줄을 트리거를 끈 채 지우는 시험은 연쇄 삭제가 돌지 않아 먼저 지운다. */
export function unlinkTestSignature(creatorId: string): void {
  psql(
    `do $$ begin if to_regclass('pii.signature_links') is not null then delete from pii.signature_link_requests where creator_id = '${creatorId}'; delete from pii.signature_links where creator_id = '${creatorId}'; end if; end $$;`,
  );
}

/** 시험 준비용 자리 표시 주소의 iv — 「it-dummy-add」. 시험 전체 정리(global-cleanup)가 이 값을 단 줄만 지운다. */
export const DUMMY_ADDRESS_IV = Buffer.from("it-dummy-add").toString("base64");

/**
 * 받는 주소가 없는 크리에이터는 승인되지 않는다(approval-signature INV-S13). 승인을 준비하는 시험은
 * 그 주문의 크리에이터에게 자리 표시 봉투를 넣어 둔다 — 이미 주소가 있으면(하루의 진짜 봉투 등) 건드리지 않는다.
 * 이름표 칸은 비워 둔다(manual/0017 적용 전 DB 에서도 넣어지게).
 */
export function ensureApprovalAddress(requestId: string): void {
  const b64 = (n: number) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString("base64");
  const envelope = JSON.stringify({ v: 1, alg: "RSA-OAEP-256+A256GCM", wrappedKey: b64(256), iv: DUMMY_ADDRESS_IV, ciphertext: b64(40) });
  psql(
    `insert into pii.creator_addresses (creator_id, envelope) select o.creator_id, '${envelope}'::jsonb from public.approval_requests q join public.orders o on o.id = q.order_id where q.request_id = '${requestId.replace(/'/g, "''")}' on conflict (creator_id) do nothing`,
  );
}

/** 그 승인 요청 주문의 크리에이터 계정 ID — 크리에이터 계정이 없으면 null */
export function creatorActorOf(requestId: string): string | null {
  const actor = psql(
    `select coalesce(c.profile_id::text, '') from public.approval_requests q join public.orders o on o.id = q.order_id join public.creators c on c.id = o.creator_id where q.request_id = '${requestId.replace(/'/g, "''")}'`,
  );
  return actor || null;
}

export type SignStartRow = {
  result: string;
  sign_request_id: string | null;
  plaintext: string | null;
  expires_at: string | null;
  envelope: unknown;
  /** 새 요청이면 그 주문의 크리에이터 ID(게이트웨이가 봉투 안의 것과 대조한다) — manual/0028 의 크리에이터 ID 판 */
  creator_id?: string | null;
  /** 새 요청이면 그 연결의 연결 요청 ID·연결 도장 — 앱이 게이트웨이에 넘겨 다시 계산하게 한다(approval-signature INV-S16 연결 도장, manual/0041) */
  link_request_id?: string | null;
  link_attestation?: string | null;
};

/** 「승인」을 누를 때의 서명 요청 만들기(approval-signature INV-S17) — 화면이 부르는 함수 그대로, 방식 fake. actor 를 주면 그 사람으로 */
export async function startSignRpc(requestId: string, actor: string | null = creatorActorOf(requestId), method = "fake"): Promise<SignStartRow> {
  const r = await adminClient().rpc("start_approval_sign", { p_actor_id: actor, p_request_id: requestId, p_method: method });
  if (r.error) throw new Error(`start_approval_sign 실패: ${r.error.message}`);
  return (Array.isArray(r.data) ? r.data[0] : r.data) as SignStartRow;
}

/** 서명 요청에 게이트웨이 거래 ID 를 적는다(가짜 창구는 fake-<요청 ID>) */
export async function recordSignTx(signRequestId: string, actor: string | null, txId = `fake-${signRequestId}`): Promise<string> {
  const r = await adminClient().rpc("record_approval_sign_tx", { p_actor_id: actor, p_sign_request_id: signRequestId, p_tx_id: txId });
  if (r.error) throw new Error(`record_approval_sign_tx 실패: ${r.error.message}`);
  return String(r.data);
}

/** 가짜 서명 결과 — 서명된 원문은 저장 원문 그대로(바꿔 넣으려면 over) */
export function settleArgs(
  signRequestId: string,
  actor: string | null,
  plaintext: string,
  over: Partial<{ p_signed_plaintext: string | null; p_signature: string | null; p_signed_at: string | null; p_method: string | null; p_actor_id: string | null }> = {},
) {
  return {
    p_actor_id: actor,
    p_sign_request_id: signRequestId,
    p_signed_plaintext: plaintext,
    p_signature: "fake-signature",
    p_signed_at: new Date().toISOString(),
    p_method: "fake",
    ...over,
  };
}

/**
 * 그 주문의 크리에이터로 승인을 끝까지 돌린다 — 화면과 같은 길: 서명 요청 만들기 → 거래 ID 적기 → 가짜 서명 결과로 승인 함수(INV-S11·S12·S17).
 * 서명 요청 만들기가 거부하면(already·not_found·expired·not_approvable·no_address …) 그 답을, 아니면 승인 함수의 답을 돌려준다.
 * ensureAddress(기본 켬): 받는 주소가 없으면 시험용 봉투를 넣는다(INV-S13).
 */
export async function approveRpc(requestId: string, opts: { ensureAddress?: boolean } = {}): Promise<{ data: string | null; error: { message: string } | null }> {
  if (opts.ensureAddress ?? true) ensureApprovalAddress(requestId);
  const actor = creatorActorOf(requestId);
  const started = await startSignRpc(requestId, actor);
  if (started.result !== "started" && started.result !== "pending") return { data: started.result, error: null };
  const signId = started.sign_request_id!;
  const tx = psql(`select coalesce(gateway_tx_id, '') from public.approval_sign_requests where id = '${signId}'`);
  if (!tx) await recordSignTx(signId, actor);
  const r = await adminClient().rpc("settle_approval_sign", settleArgs(signId, actor, started.plaintext!));
  return { data: (r.data as string | null) ?? null, error: r.error ? { message: r.error.message } : null };
}

/**
 * 같은 승인을 SQL 한 문장으로(다른 연결에서 잠금을 쥔 채 부를 때). 서명 요청 만들기·거래 ID 는 먼저 끝내 두고, 승인 함수 부르기만 돌려준다.
 */
export async function approveSql(requestId: string): Promise<string> {
  ensureApprovalAddress(requestId);
  const actor = creatorActorOf(requestId);
  const started = await startSignRpc(requestId, actor);
  if (started.result !== "started" && started.result !== "pending") throw new Error(`서명 요청을 만들지 못함: ${started.result}`);
  const signId = started.sign_request_id!;
  if (!psql(`select coalesce(gateway_tx_id, '') from public.approval_sign_requests where id = '${signId}'`)) await recordSignTx(signId, actor);
  const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
  return `select public.settle_approval_sign(${actor ? q(actor) + "::uuid" : "null"}, ${q(signId)}::uuid, ${q(started.plaintext!)}, 'fake-signature', now(), 'fake')`;
}

/**
 * 휴대폰 인증번호 받기(signup INV-U15) — 가입 화면과 같은 함수로 요청하고, 보낸 문자에서 6자리를 꺼낸다(시험 창구는 문자를 보내지 않는다).
 * 접속 주소 해시는 부를 때마다 새 값 — 같은 접속 주소 하루 스무 번 한도(INV-U10)에 시험끼리 걸리지 않게.
 */
/** 가입 번호 키(signup INV-U18) — setup-env 가 .env.local 에서 읽어 둔 값. 개발 서버와 같아야 해시·암호문이 맞는다. */
export function testPhoneKeys(): PhoneKeys {
  return readPhoneKeys(process.env);
}

/** 계정 만들기·번호 바꾸기 DB 함수의 p_phone 자리에 넣는 번호 묶음 — 앱 서버와 같은 키로 만든다(INV-U18). */
export function testPhoneBundle(accountId: string, phone: string): string {
  return phoneBundle(testPhoneKeys(), accountId, phone);
}

const PHONE_KEY_NAMES = ["FANKKUK_PHONE_ENC_KEY", "FANKKUK_PHONE_HASH_KEY"] as const;

/** 가입 처리(signUp)에 넘기는 환경의 번호 키 두 개 — setup-env 가 읽어 둔 값. */
export function phoneKeyEnv(): Record<string, string | undefined> {
  return Object.fromEntries(PHONE_KEY_NAMES.map((n) => [n, process.env[n]]));
}

/** 시험 번호의 같은 번호 찾기 해시 — 서버와 같은 키·방식. 번호로 줄을 찾을 때 `phone_hash = '${testPhoneHash(p)}'` 로 쓴다. */
export function testPhoneHash(phone: string): string {
  return phoneHash(testPhoneKeys(), phone);
}

/** pii.account_contacts 의 번호 네 칸(암호문·해시·앞 3자리·뒤 4자리)을 그 번호로 채우는 SQL 값. null 이면 넷 다 비운다. */
export function phoneColumnsSql(accountId: string, phone: string | null | undefined): { columns: string; values: string; set: string } {
  const columns = "phone_sealed, phone_hash, phone_prefix, phone_last4";
  if (phone == null) {
    return { columns, values: "null, null, null, null", set: "phone_sealed = null, phone_hash = null, phone_prefix = null, phone_last4 = null" };
  }
  const keys = testPhoneKeys();
  const { prefix, last4 } = phoneParts(phone);
  const v = [encryptPhone(keys, accountId, phone), phoneHash(keys, phone), prefix, last4];
  return {
    columns,
    values: v.map((x) => `'${x}'`).join(", "),
    set: `phone_sealed = '${v[0]}', phone_hash = '${v[1]}', phone_prefix = '${v[2]}', phone_last4 = '${v[3]}'`,
  };
}

/** 그 계정에 저장된 번호를 풀어 돌려준다. 없으면 '', 암호문이 그 계정 것이 아니면 실패한다. */
export function storedTestPhone(accountId: string): string {
  const sealed = psql(`select coalesce((select phone_sealed from pii.account_contacts where account_id = '${accountId}'), '')`);
  if (!sealed) return "";
  const phone = decryptPhone(testPhoneKeys(), accountId, sealed);
  if (phone === null) throw new Error(`저장된 번호를 풀지 못했다: ${accountId}`);
  return phone;
}

export async function requestTestPhoneCode(phone: string, ipHash?: string): Promise<{ verificationId: string; code: string }> {
  let text = "";
  const started = await startPhoneVerification(
    {
      admin: adminClient(),
      // 알림톡은 안 된 것으로 — 같은 인증번호가 문자 본문으로 와서 꺼낼 수 있다
      verifier: { kind: "fake", sendKakaoCode: async () => false, sendSms: async (_to, body) => void (text = body) },
      codeSecret: () => readPhoneCodeSecret({ NODE_ENV: "test" }), phoneKeys: testPhoneKeys,
    },
    { phone },
    ipHash ?? randomBytes(32).toString("hex"),
  );
  if (!started.ok) throw new Error(`인증번호 요청 실패: ${started.reason}`);
  const code = /인증번호 (\d{6})/.exec(text)?.[1];
  if (!code) throw new Error("문자에 인증번호가 없다");
  return { verificationId: started.verificationId, code };
}

/**
 * 같은 번호로 인증번호를 다시 받는 시험(이미 가입된 번호·같은 번호 동시 가입)용 — 그 번호의 1분 안 요청을 1분 전으로 옮긴다.
 * 1분에 한 번 한도(INV-U10)를 느슨하게 하지 않고, 「1분을 기다린 뒤 다시 받음」을 만든다. 하루 다섯 번 한도는 그대로 센다.
 */
export function waitPhoneCodeMinute(phone: string): void {
  psql(`update pii.phone_verifications set requested_at = requested_at - interval '61 seconds' where phone_hash = '${testPhoneHash(phone)}' and requested_at > now() - interval '1 minute';`);
}

/** 가입 서명 시험의 자리 표시 봉투 iv — 「it-signup-sg」. */
export const DUMMY_SIGNUP_SIGN_IV = Buffer.from("it-signup-sg").toString("base64");

/** 봉인 형식(pii.is_sealed_envelope)을 지나는 자리 표시 봉투 — 앱 서버·DB 는 봉투를 열지 않는다. */
export function dummySignupEnvelope(): Record<string, unknown> {
  const b64 = (n: number) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString("base64");
  return { v: 1, alg: "RSA-OAEP-256+A256GCM", wrappedKey: b64(256), iv: DUMMY_SIGNUP_SIGN_IV, ciphertext: b64(40) };
}

/**
 * 크리에이터 가입 3단계 카카오 서명(signup INV-U19, manual/0037)을 가짜 서명 창구로 끝낸 번호표 — 가입 화면과 같은 함수로 요청하고 결과를 확인한다.
 * 0037 이후 크리에이터 계정은 이 번호표(또는 「창구 장애 확인」이 있는 인증번호 번호표)로만 만들어진다.
 */
export async function signedTestPhone(phone: string, creatorId: string = crypto.randomUUID()): Promise<{ ticket: string; creatorId: string }> {
  const deps = { admin: adminClient(), signer: chooseApprovalSigner({ NODE_ENV: "test" }), phoneKeys: testPhoneKeys };
  const started = await startCreatorSign(deps, { identity: dummySignupEnvelope(), creatorId, phone }, randomBytes(32).toString("hex"), null);
  if (!started.ok || started.state !== "pending") throw new Error(`가입 서명 요청 실패: ${JSON.stringify(started)}`);
  const checked = await checkCreatorSign(deps, { requestId: started.requestId }, started.ticket);
  if (!checked.ok || checked.state !== "verified") throw new Error(`가입 서명 확인 실패: ${JSON.stringify(checked)}`);
  return { ticket: started.ticket, creatorId };
}

/** 인증번호를 맞혀 확인까지 끝낸 번호표(INV-U1). */
export async function verifiedTestPhone(phone: string): Promise<string> {
  const { verificationId, code } = await requestTestPhoneCode(phone);
  const checked = await checkPhoneCode(
    { admin: adminClient(), verifier: { kind: "fake", sendKakaoCode: async () => true, sendSms: async () => {} }, codeSecret: () => readPhoneCodeSecret({ NODE_ENV: "test" }), phoneKeys: testPhoneKeys },
    { verificationId, code },
  );
  if (!checked.ok) throw new Error(`인증번호 확인 실패: ${checked.reason}`);
  return verificationId;
}

/**
 * 그 계정을 이용 정지로 둔 채 run 을 돌리고, 끝나면(실패해도) 정지 줄을 지운다(member-suspension INV-MS5 — 공개 읽기에서 숨는다).
 * 확인 전 크리에이터도 공개되므로(creator-verification INV-V22, 2026-12-03) 「공개되지 않는 크리에이터」를 만들 때 쓴다.
 * 정지 함수(admin_suspend_member)는 로그인 막기·세션 지우기까지 하므로, 읽기만 보는 시험은 정지 줄만 넣는다.
 */
export async function whileSuspended(profileId: string, run: () => Promise<void>): Promise<void> {
  psql(
    `insert into public.member_suspensions (profile_id, ground, reason, suspended_by) select '${profileId}', 'payment_abuse', '시험', id from public.profiles where login_id = 'fankkuk_admin'`,
  );
  try {
    await run();
  } finally {
    psql(`delete from public.member_suspensions where profile_id = '${profileId}'`);
  }
}
