import { describe, expect, it } from "vitest";
import { createMemoryPaymentStore } from "@/entities/payment/api/memory-payment-store";
import { InvalidRegistrationError, PriceChangedError, SenderRefusedError, type PaymentStore } from "@/entities/payment/api/payment-store";
import { type PriceTable } from "@/entities/payment/model/price-table";
import { GIFT_PRICE_CHANGED_MESSAGE } from "./register-input";
import type { CreatorRelation } from "./sender-rule";
import { registerGift } from "./register-gift";

// 첫 요금표(시험용 고정값). 운영 값은 DB 요금표에서만 온다.
const PRICES: PriceTable = {
  small: { priceKrw: 6900, carrierCostKrw: 4000, inspectionFeeKrw: 1500 },
  medium: { priceKrw: 8900, carrierCostKrw: 5000, inspectionFeeKrw: 2000 },
  large: { priceKrw: 10900, carrierCostKrw: 6500, inspectionFeeKrw: 2500 },
};
const readPrices = async (): Promise<PriceTable> => PRICES;

const FAN = { userId: "fan-byeolbit", role: "fan" } as const;
// payment INV-M25: 팬이 보내는 등록에는 결제 화면에서 봉인한 반송 주소와 할증 구분이 같이 온다(형식만 맞춘 봉인 — 복호화는 이 시험의 대상이 아니다)
const SEALED = { v: 1, alg: "RSA-OAEP-256+A256GCM", wrappedKey: btoa("k".repeat(256)), iv: btoa("i".repeat(12)), ciphertext: btoa("c".repeat(40)) };
const form = { creatorId: "00000000-0000-4000-b000-000000000001", itemCategory: "other", itemOther: "손편지", smallCount: "2", mediumCount: "1", largeCount: "0", electronicsOrMetal: "no", quotedTotalKrw: 22700, returnAddress: SEALED, returnRegion: "none" };

// INV-L9: 팬·크리에이터 모두 관계(받는 크리에이터를 팔로우했는가)를 읽는다. 기본은 팔로우한 상태
const FOLLOWING = async (): Promise<CreatorRelation | null> => ({ receiverIsSelf: false, senderFollows: true, receiverVerified: true });

/** 반송 주소 사본 저장(payment INV-M25 ②) — 부른 순서와 인자를 남긴다 */
function returnSaver(reply: "saved" | "not_found" | "closed" | Error = "saved") {
  const calls: { orderNo: string; address: unknown; region: string }[] = [];
  const save = async (orderNo: string, address: unknown, region: string) => {
    calls.push({ orderNo, address, region });
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { calls, save };
}

function setup(relation: (senderId: string, creatorId: string) => Promise<CreatorRelation | null> = FOLLOWING) {
  const store = createMemoryPaymentStore({ env: { NODE_ENV: "test" } });
  const saver = returnSaver();
  return { store, saver, deps: { store, newOrderNo: () => "FC-TEST1", creatorRelation: relation, readPrices, saveReturnAddress: saver.save } };
}

const CREATOR = { userId: "creator-byeolbit", role: "creator" } as const;
const relationIs = (r: CreatorRelation) => async () => r;

describe("선물 등록 = 주문 + 결제 대기", () => {
  it("INV-M1 (S1): 결제 금액은 상자 구간으로 서버가 계산한다 — 소형 2 + 중형 1 = 22,700원", async () => {
    const { deps, store } = setup();
    const r = await registerGift({ ...deps, viewer: FAN }, form);
    expect(r).toMatchObject({ ok: true, orderNo: "FC-TEST1", amountKrw: 22700 });
    if (!r.ok) throw new Error();
    expect((await store.find(r.orderId))?.amountKrw).toBe(22700);
  });

  it("INV-M1 (S1b, 실패경로): 본문에 금액을 넣어도 쓰지 않는다", async () => {
    const { deps, store } = setup();
    const r = await registerGift({ ...deps, viewer: FAN }, { ...form, amountKrw: 100, totalKrw: 100 });
    if (!r.ok) throw new Error();
    expect((await store.find(r.orderId))?.amountKrw).toBe(22700);
  });

  it("입력 경계를 지난다 — 상자 11개면 저장하지 않는다", async () => {
    const { deps, store } = setup();
    const r = await registerGift({ ...deps, viewer: FAN }, { ...form, smallCount: "11", mediumCount: "0" });
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(store.registrations()).toEqual([]);
  });
});

describe("payment INV-M25: 팬 선물의 반송 주소는 결제 화면에서 받아 주문 사본으로 둔다", () => {
  it("INV-M25 (S25): 등록한 주문에 봉인된 반송 주소와 구분을 그 주문번호로 저장한다", async () => {
    const { deps, saver } = setup();
    const r = await registerGift({ ...deps, viewer: FAN }, { ...form, returnRegion: "jeju" });
    expect(r).toMatchObject({ ok: true, orderNo: "FC-TEST1" });
    expect(saver.calls).toEqual([{ orderNo: "FC-TEST1", address: SEALED, region: "jeju" }]);
  });

  it("INV-M25 (S25b, 실패경로): 반송 주소가 없으면 400, 주문을 만들지 않는다", async () => {
    const { deps, store, saver } = setup();
    const { returnAddress: _omit, ...withoutAddress } = form;
    void _omit;
    expect(await registerGift({ ...deps, viewer: FAN }, withoutAddress)).toMatchObject({ ok: false, status: 400 });
    expect(store.registrations()).toEqual([]);
    expect(saver.calls).toEqual([]);
  });

  it("INV-M25 (S25b, 실패경로): 봉인 꼴이 아닌 주소(평문)·목록 밖 구분이면 400, 주문을 만들지 않는다", async () => {
    const { deps, store, saver } = setup();
    for (const bad of [{ returnAddress: "서울시 마포구 1" }, { returnAddress: { ...SEALED, v: 2 } }, { returnRegion: "63000" }, { returnRegion: undefined }]) {
      expect(await registerGift({ ...deps, viewer: FAN }, { ...form, ...bad })).toMatchObject({ ok: false, status: 400 });
    }
    expect(store.registrations()).toEqual([]);
    expect(saver.calls).toEqual([]);
  });

  it("INV-M25 (S25b, 실패경로): 사본을 저장하지 못하면(결과가 saved 가 아님·오류) 결제창으로 가지 않는다", async () => {
    for (const reply of ["not_found", "closed", new Error("db")] as const) {
      const { deps } = setup();
      const saver = returnSaver(reply);
      const r = await registerGift({ ...deps, saveReturnAddress: saver.save, viewer: FAN }, form);
      expect(r).toMatchObject({ ok: false, status: 503 });
      expect(saver.calls).toHaveLength(1);
    }
  });

  it("INV-M25: 크리에이터가 보내는 선물은 반송 주소를 받지 않는다 — 크리에이터 등록 주소를 쓴다(address-protection INV-P13)", async () => {
    const { deps, saver } = setup();
    const { returnAddress: _a, returnRegion: _r, ...creatorForm } = form;
    void _a;
    void _r;
    expect(await registerGift({ ...deps, viewer: CREATOR }, creatorForm)).toMatchObject({ ok: true });
    expect(saver.calls).toEqual([]);
  });
});

describe("INV-L3: 쓰기에 넘기는 사람은 확인한 로그인 사용자다", () => {
  it("INV-L3 (S3, 실패경로): 본문에 다른 팬 ID 를 넣어도 주문의 팬은 로그인한 사람이다", async () => {
    const { deps, store } = setup();
    const r = await registerGift({ ...deps, viewer: FAN }, { ...form, fanId: "fan-daltokki", fan_id: "fan-daltokki", userId: "fan-daltokki" });
    expect(r.ok).toBe(true);
    expect(store.registrations().map((x) => x.fanId)).toEqual(["fan-byeolbit"]);
  });

  it("INV-L3 (S3b, 실패경로): 로그인하지 않았으면 401, 아무것도 저장하지 않는다", async () => {
    const { deps, store } = setup();
    expect(await registerGift({ ...deps, viewer: null }, form)).toMatchObject({ ok: false, status: 401 });
    expect(store.registrations()).toEqual([]);
  });

  it("INV-L3 (S3c, 실패경로): 운영자 계정이면 403, 아무것도 저장하지 않는다", async () => {
    const { deps, store } = setup();
    expect(await registerGift({ ...deps, viewer: { userId: "x", role: "operator" } }, form)).toMatchObject({ ok: false, status: 403 });
    expect(store.registrations()).toEqual([]);
  });
});

describe("크리에이터가 보내는 선물 (INV-L8·INV-L9)", () => {
  it("INV-L8 (S3d, 실패경로): 자기 자신에게 보내면 403, 아무것도 저장하지 않는다", async () => {
    const { deps, store } = setup(relationIs({ receiverIsSelf: true, senderFollows: true, receiverVerified: true }));
    const r = await registerGift({ ...deps, viewer: CREATOR }, form);
    expect(r).toMatchObject({ ok: false, status: 403, message: "본인에게는 선물을 보낼 수 없습니다." });
    expect(store.registrations()).toEqual([]);
  });

  it("INV-L8 (S3d, 실패경로): 실제 관계 읽기처럼 자기 자신이면 팔로우가 false 로 와도 「자기 자신」 이유로 거부한다", async () => {
    const { deps, store } = setup(relationIs({ receiverIsSelf: true, senderFollows: false, receiverVerified: true }));
    const r = await registerGift({ ...deps, viewer: CREATOR }, form);
    expect(r).toMatchObject({ ok: false, status: 403, message: "본인에게는 선물을 보낼 수 없습니다." });
    expect(store.registrations()).toEqual([]);
  });

  it("INV-L3·INV-L9 (S3e): 팔로우가 있으면 등록되고, 보내는 사람은 로그인한 크리에이터다", async () => {
    const asked: [string, string][] = [];
    const { deps, store } = setup(async (senderId, creatorId) => {
      asked.push([senderId, creatorId]);
      return { receiverIsSelf: false, senderFollows: true, receiverVerified: true };
    });
    const r = await registerGift({ ...deps, viewer: CREATOR }, { ...form, fanId: "fan-daltokki" });
    expect(r.ok).toBe(true);
    expect(store.registrations().map((x) => [x.fanId, x.creatorId])).toEqual([["creator-byeolbit", form.creatorId]]);
    // 관계는 본문이 아니라 로그인한 사람 기준으로 읽는다
    expect(asked).toEqual([["creator-byeolbit", form.creatorId]]);
  });

  it("INV-L9 (S3f, 실패경로): 크리에이터가 받는 크리에이터를 팔로우하지 않았으면 403, 아무것도 저장하지 않는다", async () => {
    const { deps, store } = setup(relationIs({ receiverIsSelf: false, senderFollows: false, receiverVerified: true }));
    const r = await registerGift({ ...deps, viewer: CREATOR }, form);
    expect(r).toMatchObject({ ok: false, status: 403, message: "선물을 보낼 크리에이터를 먼저 팔로우해 주세요." });
    expect(store.registrations()).toEqual([]);
  });

  it("INV-L9 (S3g, 실패경로): 팬도 받는 크리에이터를 팔로우하지 않았으면 403, 아무것도 저장하지 않는다 — 관계는 로그인한 팬 기준", async () => {
    const asked: string[] = [];
    const { deps, store } = setup(async (senderId) => {
      asked.push(senderId);
      return { receiverIsSelf: false, senderFollows: false, receiverVerified: true };
    });
    const r = await registerGift({ ...deps, viewer: FAN }, { ...form, fanId: "fan-daltokki" });
    expect(r).toMatchObject({ ok: false, status: 403, message: "선물을 보낼 크리에이터를 먼저 팔로우해 주세요." });
    expect(store.registrations()).toEqual([]);
    expect(asked).toEqual(["fan-byeolbit"]);
  });

  it("INV-L9 (S3g): 팬이 팔로우했으면 등록된다", async () => {
    const { deps } = setup(FOLLOWING);
    expect((await registerGift({ ...deps, viewer: FAN }, form)).ok).toBe(true);
  });

  it("INV-L9 (실패경로): 팬이 보낼 때도 받는 크리에이터를 못 찾으면 404", async () => {
    const { deps, store } = setup(async () => null);
    expect(await registerGift({ ...deps, viewer: FAN }, form)).toMatchObject({ ok: false, status: 404 });
    expect(store.registrations()).toEqual([]);
  });

  it("INV-L9 (실패경로): 받는 크리에이터를 못 찾으면 404 로 보내지 않는다", async () => {
    const { deps, store } = setup(async () => null);
    expect(await registerGift({ ...deps, viewer: CREATOR }, form)).toMatchObject({ ok: false, status: 404 });
    expect(store.registrations()).toEqual([]);
  });

  it("INV-L8·L9 두 번째 장치: 서버 판정을 지나도 DB 가 거부하면 403 으로 돌려준다", async () => {
    const { deps } = setup(relationIs({ receiverIsSelf: false, senderFollows: true, receiverVerified: true }));
    const refusing: PaymentStore = { ...deps.store, create: async () => { throw new SenderRefusedError("no_follow"); } };
    const r = await registerGift({ ...deps, store: refusing, viewer: CREATOR }, form);
    expect(r).toMatchObject({ ok: false, status: 403 });
  });
});

describe("채널 이사 중인 크리에이터 (creator-verification INV-V12)", () => {
  it("INV-V12 (S12, 실패경로): DB 등록 함수가 이사 중으로 거부하면 409 와 서버 문구를 그대로 돌려준다 — 팬·크리에이터 둘 다", async () => {
    for (const viewer of [FAN, CREATOR]) {
      const { deps } = setup(relationIs({ receiverIsSelf: false, senderFollows: true, receiverVerified: true }));
      const refusing: PaymentStore = { ...deps.store, create: async () => { throw new SenderRefusedError("moving"); } };
      const r = await registerGift({ ...deps, store: refusing, viewer }, form);
      expect(r).toEqual({ ok: false, status: 409, message: "채널 변경 확인 중에는 선물을 보낼 수 없습니다. 확인 완료 후 다시 시도해 주세요." });
    }
  });
});

describe("채널 인증 전 크리에이터 (creator-verification INV-V22·V24)", () => {
  const UNVERIFIED = "채널 인증을 마친 크리에이터에게만 선물을 보낼 수 있습니다.";

  it("INV-V22 (S22b, 실패경로): 받는 크리에이터가 인증 전이면 DB 앞에서 409 와 그 문구, 아무것도 저장하지 않는다 — 팬·크리에이터 둘 다", async () => {
    for (const viewer of [FAN, CREATOR]) {
      const { deps, store } = setup(relationIs({ receiverIsSelf: false, senderFollows: true, receiverVerified: false }));
      const r = await registerGift({ ...deps, viewer }, form);
      expect(r).toEqual({ ok: false, status: 409, message: UNVERIFIED });
      expect(store.registrations()).toEqual([]);
    }
  });

  it("INV-V24 (실패경로): 서버 판정 뒤 승인이 취소돼 DB 가 인증 전으로 거부하면 같은 409 와 문구", async () => {
    const { deps } = setup(relationIs({ receiverIsSelf: false, senderFollows: true, receiverVerified: true }));
    const refusing: PaymentStore = { ...deps.store, create: async () => { throw new SenderRefusedError("unverified"); } };
    const r = await registerGift({ ...deps, store: refusing, viewer: FAN }, form);
    expect(r).toEqual({ ok: false, status: 409, message: UNVERIFIED });
  });

  it("INV-V22 (S22f): 인증된 크리에이터면 등록된다", async () => {
    const { deps, store } = setup(relationIs({ receiverIsSelf: false, senderFollows: true, receiverVerified: true }));
    expect((await registerGift({ ...deps, viewer: FAN }, form)).ok).toBe(true);
    expect(store.registrations()).toHaveLength(1);
  });
});

describe("요금표 (admin-console INV-K3)", () => {
  it("INV-K3: 금액은 요청마다 읽은 요금표로 계산한다 — 표가 바뀌면 등록 금액도 바뀐다", async () => {
    const { deps, store } = setup();
    const raised: PriceTable = { ...PRICES, small: { ...PRICES.small, priceKrw: 7400 } };
    const r = await registerGift({ ...deps, viewer: FAN, readPrices: async () => raised }, { ...form, quotedTotalKrw: 7400 * 2 + 8900 });
    expect(r).toMatchObject({ ok: true, amountKrw: 7400 * 2 + 8900 });
    if (!r.ok) throw new Error();
    expect((await store.find(r.orderId))?.amountKrw).toBe(7400 * 2 + 8900);
  });

  it("INV-K3 (실패경로): 읽은 뒤 요금이 바뀌어 DB 가 금액을 거부하면 409 와 다시 확인하라는 문구", async () => {
    const { deps } = setup();
    const refusing: PaymentStore = { ...deps.store, create: async () => { throw new PriceChangedError(); } };
    const r = await registerGift({ ...deps, store: refusing, viewer: FAN }, form);
    expect(r).toEqual({ ok: false, status: 409, message: GIFT_PRICE_CHANGED_MESSAGE });
  });

  it("INV-K3 (실패경로): 화면이 보여 준 합계가 등록 순간 요금표의 합계와 다르면 DB 를 부르기 전에 409", async () => {
    const { deps, store } = setup();
    // 화면은 22,700 을 보고 있었는데 그 사이 소형이 7,400 으로 올랐다 → 서버 계산은 23,700
    const raised: PriceTable = { ...PRICES, small: { ...PRICES.small, priceKrw: 7400 } };
    const r = await registerGift({ ...deps, viewer: FAN, readPrices: async () => raised }, form);
    expect(r).toEqual({ ok: false, status: 409, message: GIFT_PRICE_CHANGED_MESSAGE });
    expect(store.registrations()).toEqual([]);
  });

  it("INV-K3 · INV-M1: 화면 합계는 비교에만 쓴다 — 결제 기록의 금액은 서버가 계산한 칸 나눔이다", async () => {
    const { deps, store } = setup();
    const r = await registerGift({ ...deps, viewer: FAN }, form);
    if (!r.ok) throw new Error();
    expect((await store.find(r.orderId))?.charge).toEqual({ goodsKrw: 0, serviceFeeKrw: 4700, inspectionFeeKrw: 5000, shippingFeeKrw: 13000, totalKrw: 22700 });
  });

  it("INV-K3 (실패경로): 화면 합계가 없거나 숫자가 아니면 400, 아무것도 저장하지 않는다", async () => {
    const { deps, store } = setup();
    for (const quotedTotalKrw of [undefined, "22700", -1, 22700.5]) {
      expect(await registerGift({ ...deps, viewer: FAN }, { ...form, quotedTotalKrw })).toMatchObject({ ok: false, status: 400 });
    }
    expect(store.registrations()).toEqual([]);
  });
});

describe("주문번호", () => {
  it("만든 주문번호가 이미 있으면 새 번호로 다시 등록한다", async () => {
    const store = createMemoryPaymentStore({ env: { NODE_ENV: "test" } });
    const nos = ["FC-SAME1", "FC-SAME1", "FC-OTHER"];
    const newNo = () => nos.shift()!;
    const first = await registerGift({ store, viewer: FAN, newOrderNo: newNo, creatorRelation: FOLLOWING, readPrices, saveReturnAddress: returnSaver().save }, form);
    const second = await registerGift({ store, viewer: FAN, newOrderNo: newNo, creatorRelation: FOLLOWING, readPrices, saveReturnAddress: returnSaver().save }, form);
    expect(first).toMatchObject({ ok: true, orderNo: "FC-SAME1" });
    expect(second).toMatchObject({ ok: true, orderNo: "FC-OTHER" });
    expect(store.registrations()).toHaveLength(2);
  });
});

describe("받는 양 조절 (creator-receiving INV-B2·B4·B6·B9)", () => {
  function refusingStore(reason: "resting" | "limit" | "hard_item"): PaymentStore {
    const base = createMemoryPaymentStore({ env: { NODE_ENV: "test" } });
    return { ...base, create: async () => { throw new SenderRefusedError(reason); } };
  }

  it("INV-B2 S2 (실패경로): DB 가 쉬는 중으로 거부하면 409 와 쉬는 중 안내", async () => {
    const { deps } = setup();
    const r = await registerGift({ ...deps, store: refusingStore("resting"), viewer: FAN }, form);
    expect(r).toEqual({ ok: false, status: 409, message: "현재 선물 받기를 중단한 크리에이터입니다." });
  });

  it("팬당 한도(2026-11-14 없앰): DB 가 옛 한도 거부를 내더라도 409 와 고정 문구 하나 — 날짜를 계산하지 않는다", async () => {
    const { deps } = setup();
    const r = await registerGift({ ...deps, store: refusingStore("limit"), viewer: FAN, now: () => new Date("2026-10-10T03:00:00Z") }, form);
    expect(r).toEqual({ ok: false, status: 409, message: "이번 달 선물 한도에 도달했습니다. 다음 달 1일부터 다시 보낼 수 있습니다." });
  });

  it("INV-H7 S7 (실패경로): DB 가 받기 어려운 품목으로 거부하면 409 와 이유(hard_item) — 화면이 요금 변경과 가른다", async () => {
    const { deps } = setup();
    const r = await registerGift({ ...deps, store: refusingStore("hard_item"), viewer: FAN }, { ...form, itemCategory: "flower" });
    expect(r).toEqual({ ok: false, status: 409, message: "현재 선택한 종류의 선물을 받지 않는 크리에이터입니다. 다른 종류를 선택해 주세요.", reason: "hard_item" });
  });

  it("INV-H7: 다른 409(쉬는 중)에는 이유 칸이 없다", async () => {
    const { deps } = setup();
    expect(await registerGift({ ...deps, store: refusingStore("resting"), viewer: FAN }, form)).not.toHaveProperty("reason");
  });

  it("INV-H1: 종류 코드와 기타 글을 등록에 넘긴다 — 기타가 아니면 글은 null", async () => {
    const { deps, store } = setup();
    expect((await registerGift({ ...deps, viewer: FAN }, form)).ok).toBe(true);
    expect((await registerGift({ ...deps, newOrderNo: () => "FC-TEST2", viewer: FAN }, { ...form, itemCategory: "electronics", itemOther: "무시" })).ok).toBe(true);
    expect(store.registrations().map((x) => [x.itemCategory, x.itemOther, x.hasElectronicsOrMetal])).toEqual([
      ["other", "손편지", false],
      ["electronics", null, true],
    ]);
  });

  it("metrics INV-Q5: 화면이 보낸 안내 품목을 등록에 넘긴다 — 목록 밖 값은 버린다", async () => {
    const { deps, store } = setup();
    expect((await registerGift({ ...deps, viewer: FAN }, { ...form, itemCategory: "doll", hardNoticeCategory: "flower" })).ok).toBe(true);
    expect((await registerGift({ ...deps, newOrderNo: () => "FC-TEST2", viewer: FAN }, { ...form, hardNoticeCategory: "<b>" })).ok).toBe(true);
    expect(store.registrations().map((x) => [x.itemCategory, x.hardNoticeCategory])).toEqual([
      ["doll", "flower"],
      ["other", null],
    ]);
  });

  it("INV-B9: 고른 기념일 표시는 이름 그대로 등록에 넘긴다(7일 안인지는 DB 가 그날 다시 본다)", async () => {
    const { deps, store } = setup();
    expect((await registerGift({ ...deps, viewer: FAN }, { ...form, anniversaryName: " 데뷔일 " })).ok).toBe(true);
    expect((await registerGift({ ...deps, newOrderNo: () => "FC-TEST2", viewer: FAN }, form)).ok).toBe(true);
    expect(store.registrations().map((x) => x.anniversaryName)).toEqual(["데뷔일", null]);
  });

  it("INV-B9 (실패경로): 13자 넘는 표시 이름은 400, 저장하지 않는다", async () => {
    const { deps, store } = setup();
    expect(await registerGift({ ...deps, viewer: FAN }, { ...form, anniversaryName: "가".repeat(13) })).toMatchObject({ ok: false, status: 400 });
    expect(store.registrations()).toEqual([]);
  });
});

describe("together INV-F7: 나만 보는 메모는 등록과 같은 처리로 넘긴다", () => {
  it("INV-F7 S7: 메모를 등록 내용에 실어 한 번에 넘긴다 — 물품 이름은 그대로다", async () => {
    const { deps, store } = setup();
    const r = await registerGift({ ...deps, viewer: FAN }, { ...form, memoTitle: "생일 편지와 인형", memoBody: "첫 줄\n둘째 줄\n셋째 줄" });
    expect(r.ok).toBe(true);
    expect(store.registrations().map((x) => [x.itemOther, x.memo])).toEqual([["손편지", { title: "생일 편지와 인형", body: "첫 줄\n둘째 줄\n셋째 줄" }]]);
  });

  it("INV-F7 (실패경로): 기타가 아닌 종류면 물품 이름 글은 비어 있고 메모 이름으로 채우지 않는다", async () => {
    const { deps, store } = setup();
    expect((await registerGift({ ...deps, viewer: FAN }, { ...form, itemCategory: "doll", itemOther: undefined, memoTitle: "생일 편지와 인형" })).ok).toBe(true);
    expect(store.registrations().map((x) => [x.itemCategory, x.itemOther, x.memo?.title])).toEqual([["doll", null, "생일 편지와 인형"]]);
  });

  it("INV-F7: 메모를 안 적으면 null 로 넘긴다", async () => {
    const { deps, store } = setup();
    expect((await registerGift({ ...deps, viewer: FAN }, form)).ok).toBe(true);
    expect(store.registrations().map((x) => x.memo)).toEqual([null]);
  });

  it("INV-F7 S7b (실패경로): 선물 이름 21자 또는 내용 201자면 400, 주문도 메모도 저장하지 않는다", async () => {
    const { deps, store } = setup();
    expect(await registerGift({ ...deps, viewer: FAN }, { ...form, memoTitle: "가".repeat(21) })).toMatchObject({ ok: false, status: 400, errors: { memoTitle: expect.any(String) } });
    expect(await registerGift({ ...deps, viewer: FAN }, { ...form, memoBody: "가".repeat(201) })).toMatchObject({ ok: false, status: 400, errors: { memoBody: expect.any(String) } });
    expect(store.registrations()).toEqual([]);
  });
});

describe("together INV-F7: 입력 검사를 지나 DB 가 길이로 거부해도 입력 오류다", () => {
  it("INV-F7 S7b (실패경로): 등록 함수가 22023(InvalidRegistrationError)으로 거부하면 400 — 500 으로 터지지 않는다", async () => {
    const { deps } = setup();
    const refusing: PaymentStore = { ...deps.store, create: async () => { throw new InvalidRegistrationError("선물 이름은 한 줄 20자까지"); } };
    const r = await registerGift({ ...deps, store: refusing, viewer: FAN }, form);
    expect(r).toEqual({ ok: false, status: 400, errors: {} });
  });
});

describe("payment INV-M24: 제주·도서 할증", () => {
  it("INV-M24 S24: 저장소가 상자마다 할증을 더해 저장하면 그 금액과 할증을 돌려준다 — 화면이 「제주·도서 지역 할증」 줄을 그린다", async () => {
    const store = createMemoryPaymentStore({ env: { NODE_ENV: "test" }, surchargePerBox: { [form.creatorId]: 4000 } });
    const r = await registerGift({ store, newOrderNo: () => "FC-TEST1", creatorRelation: FOLLOWING, readPrices, saveReturnAddress: returnSaver().save, viewer: FAN }, form);
    expect(r).toMatchObject({ ok: true, amountKrw: 22700 + 3 * 4000, surchargeKrw: 3 * 4000 });
  });

  it("INV-M24 S24b: 할증이 없으면 0 — 금액은 요금표 합 그대로", async () => {
    const { deps } = setup();
    expect(await registerGift({ ...deps, viewer: FAN }, form)).toMatchObject({ ok: true, amountKrw: 22700, surchargeKrw: 0 });
  });

  it("INV-M24 (실패경로): 화면이 보여 준 합계(할증 전)는 할증 때문에 「요금이 바뀌었다」로 거부되지 않는다", async () => {
    const store = createMemoryPaymentStore({ env: { NODE_ENV: "test" }, surchargePerBox: { [form.creatorId]: 5000 } });
    const r = await registerGift({ store, newOrderNo: () => "FC-TEST1", creatorRelation: FOLLOWING, readPrices, saveReturnAddress: returnSaver().save, viewer: FAN }, form);
    expect(r.ok).toBe(true);
  });
});
