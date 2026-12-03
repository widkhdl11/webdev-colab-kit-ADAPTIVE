import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestAccount, removeTestAccounts, type TestAccount, FIXTURE_PASSWORD } from "./account-fixtures";
import { resetLink, setHandleOk, verifyCreator } from "./creator-link-helpers";
import { CV, createCvAccounts, dropCvAccounts, resetCv } from "./creator-verification-helpers";
import { giftBoxes, resetReplySettings } from "./gift-reply-helpers";
import { deleteTestBlocks, deleteTestOrders, linkTestSignature, psql, signedInClient, unlinkTestSignature } from "./helpers";
import { allStoredObjects, clearGiftPhotos, jpegWithGps, kstDateDaysAgo, paidOrder, photoFiles, sessionCookie } from "./together-helpers";
import { SPECIAL_MOMENT_TEXT } from "@/entities/together/model/special-moment";
import { GIFT_PHOTO_PRIVATE } from "@/features/gift-photo/ui/gift-photo-manager";

// 함께한 시간 화면·사진 라우트를 떠 있는 개발 서버(기본 http://localhost:3000, FK_TEST_APP_URL)에 실제 HTTP 로 연다
// (docs/specs/together.md INV-F1·F2·F5·F6, 「내 선물」 묶음). 로그인은 시험 계정으로 받은 세션 쿠키를 Cookie 머리줄에 싣는다.
// 개발 서버는 이 시험과 같은 로컬 Supabase 를 본다. 서버가 꺼져 있으면 실패다.
// 팬은 시드 계정이 아니라 새로 만든 시험 계정 둘 — 시드 팬에게는 다른 크리에이터에게 보낸 시드 주문이 있어 「크리에이터 한 명」을 만들 수 없다.

const APP = process.env.FK_TEST_APP_URL ?? "http://localhost:3000";
const A = CV.haru;
const B = CV.summer;
const IDS = [A, B].map((c) => `'${c.creatorId}'`).join(", ");
const HANDLE = "tg_haru_page";
/** 상자 값 — 화면에 나오면 금액이 새어 나간 것이다. */
const BOX_PRICE = "6,900";

let fanA: TestAccount;
let fanB: TestAccount;
const cookies = new Map<string, string>();

type Who = "fanA" | "fanB" | "creator" | "operator";

async function cookieOf(who: Who): Promise<string> {
  const hit = cookies.get(who);
  if (hit) return hit;
  const c =
    who === "creator"
      ? await sessionCookie(`${A.login}@fankkuk.test`, "fankkuk-local-1234")
      : who === "operator"
        ? await sessionCookie("fankkuk_staff@fankkuk.test", "fankkuk-local-1234")
        : await sessionCookie((who === "fanA" ? fanA : fanB).loginEmail, FIXTURE_PASSWORD);
  cookies.set(who, c);
  return c;
}

async function open(path: string, who: Who | null): Promise<Response> {
  const headers: Record<string, string> = { accept: "text/html" };
  if (who) headers.cookie = await cookieOf(who);
  return fetch(`${APP}${path}`, { redirect: "manual", headers });
}

async function html(path: string, who: Who): Promise<string> {
  const res = await open(path, who);
  expect(res.status, path).toBe(200);
  return res.text();
}

// 상태 코드가 아니라 본문으로 판정한다. 함께한 시간 경로에는 로딩 화면(loading.tsx)이 있어서, 서버가 그 뼈대를 먼저 보내면서
// 상태 코드 200 이 확정된다 — 그 뒤에 나는 「없는 페이지」·「넘기기」는 본문 안의 Next 표시로만 남는다(처음부터 404·307 로 오는 경우도 같이 받는다).

/** 넘어갈 경로(+물음표 뒤) — location 머리줄, 또는 본문의 Next 넘김 표시(<meta id="__next-page-redirect" ... content="1;url=...">). 넘김이 없으면 "". */
async function redirectOf(path: string, who: Who | null): Promise<string> {
  const res = await open(path, who);
  const loc = res.headers.get("location") ?? (await res.text()).match(/<meta id="__next-page-redirect" http-equiv="refresh" content="\d+;url=([^"]+)"/)?.[1] ?? null;
  const u = loc ? new URL(loc.replaceAll("&amp;", "&"), APP) : null;
  return u ? `${u.pathname}${u.search}` : "";
}

/** 없는 페이지인가 — 상태 404, 또는 본문에 Next 의 없는 페이지 표시(NEXT_HTTP_ERROR_FALLBACK;404)와 검색 제외 메타가 둘 다 있다. */
function isNotFound(status: number, body: string): boolean {
  return status === 404 || (body.includes("NEXT_HTTP_ERROR_FALLBACK;404") && body.includes('<meta name="robots" content="noindex"/>'));
}

/** 없는 페이지이고, 그 주문의 기록(크리에이터 이름·「함께한 시간」 글자·사진 주소)이 본문 어디에도(스크립트 포함) 없다. */
async function expectMissing(path: string, who: Who, label: string, orderNo?: string): Promise<void> {
  const res = await open(path, who);
  const body = await res.text();
  expect(isNotFound(res.status, body), `${label} 없는 페이지`).toBe(true);
  expectNoRecord(body, who, label);
  if (orderNo) expect(body, `${label} 사진 주소`).not.toContain(`/api/gifts/photo/${orderNo}`);
}

/** 본문(스크립트 포함)에 함께한 시간 화면의 글자가 없다 — 크리에이터 이름·「함께한 시간」·머리의 「함께한 선물」 개수 칸·「처음 선물한 날」. */
function expectNoRecord(body: string, who: Who | null, label: string): void {
  // 그 크리에이터 본인은 상단 바에 자기 이름이 있으니 이름 검사에서 뺀다 — 대신 아래 화면 고유 글자 둘이 그 자리를 붙든다
  if (who !== "creator") expect(body, `${label} 크리에이터 이름`).not.toContain(A.name);
  expect(body, `${label} 함께한 시간`).not.toContain("함께한 시간");
  expect(body, `${label} 함께한 선물`).not.toContain("함께한 선물");
  expect(body, `${label} 처음 선물한 날`).not.toContain("처음 선물한 날");
}

/** 넘김 응답의 본문 — 넘기기 전에 기록이 실려 나가지 않았는지 볼 때 쓴다. */
async function bodyOf(path: string, who: Who | null): Promise<string> {
  return (await open(path, who)).text();
}

/** 화면 HTML 안의 보이는 글자 — 태그·스크립트를 걷어 낸다. */
function visibleText(page: string): string {
  return page
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    // React 가 이어진 글자 조각 사이에 넣는 빈 주석 — 화면에서는 붙어 보인다
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
}

async function upload(orderNo: string, who: "fanA" | "fanB" | null, bytes: Buffer): Promise<Response> {
  const form = new FormData();
  form.append("photo", new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }), "gift.jpg");
  const headers: Record<string, string> = { origin: APP };
  if (who) headers.cookie = await cookieOf(who);
  return fetch(`${APP}/api/gifts/photo/${orderNo}`, { method: "POST", body: form, headers, redirect: "manual" });
}

function follow(fanId: string): void {
  psql(`insert into public.follows (fan_id, creator_id) values ('${fanId}', '${A.creatorId}') on conflict do nothing`);
}

beforeAll(async () => {
  try {
    await fetch(APP, { redirect: "manual" });
  } catch {
    throw new Error(`개발 서버(${APP})가 떠 있어야 한다 — npm run dev 로 띄운 뒤 실행한다`);
  }
  createCvAccounts();
  // 크리에이터 페이지는 승인 서명을 연결한 크리에이터에게만 「선물 보내기」를 보인다(creator-link INV-E15) — 이 파일은 팔로우·받기 상태를 본다
  linkTestSignature(A.creatorId);
  fanA = await createTestAccount({ tag: "tgfana" });
  fanB = await createTestAccount({ tag: "tgfanb" });
}, 60_000);
beforeEach(async () => {
  psql(`delete from public.member_suspensions where profile_id in ('${A.id}', '${B.id}')`);
  deleteTestOrders();
  deleteTestBlocks();
  resetCv();
  resetLink();
  resetReplySettings(IDS);
  await clearGiftPhotos([fanA.userId, fanB.userId]);
  verifyCreator(A.creatorId, "cvt-tgr-a");
  verifyCreator(B.creatorId, "cvt-tgr-b");
  await setHandleOk(A.login, HANDLE);
  psql(`update public.creators set resume_on = null, birthday_month = null, birthday_day = null where id in (${IDS})`);
});
afterAll(async () => {
  psql(`delete from public.member_suspensions where profile_id in ('${A.id}', '${B.id}')`);
  deleteTestOrders();
  deleteTestBlocks();
  resetLink();
  psql(`update public.creators set resume_on = null, birthday_month = null, birthday_day = null where id in (${IDS})`);
  if (fanA && fanB) await clearGiftPhotos([fanA.userId, fanB.userId]);
  removeTestAccounts();
  unlinkTestSignature(A.creatorId);
  dropCvAccounts();
});

describe("함께한 시간 화면 — 본인만 (INV-F1)", () => {
  it("INV-F1 S1: 보낸 팬은 링크 주소로 자기 기록을 본다 — 이름·처음 선물한 날·숫자", async () => {
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    giftBoxes(fanA.userId, A.creatorId, 1);
    const page = await html(`/gifts/with/${HANDLE}`, "fanA");
    // 본인은 기록이 있다 — 아래 「없는 페이지」 판정이 이 응답에는 걸리지 않음을 같이 본다
    expect(isNotFound(200, page)).toBe(false);
    const text = visibleText(page);
    expect(text).toContain(`${A.name}님과 함께한 시간`);
    expect(text).toContain(GIFT_PHOTO_PRIVATE);
    expect(text).toMatch(/함께한 선물 2\s*개/);
    expect(text).toContain(kstDateDaysAgo(5).replaceAll("-", "."));
  });

  it("INV-F1 S1 (실패경로): 다른 팬·그 크리에이터가 같은 주소를 열면 없는 페이지, 로그인 안 함은 로그인으로", async () => {
    const orderNo = paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    for (const who of ["fanB", "creator"] as const) {
      await expectMissing(`/gifts/with/${HANDLE}`, who, who, orderNo);
      // ID 주소는 기록을 읽기 전에 공개 링크 주소로 넘긴다(링크 주소는 크리에이터 페이지 주소라 공개다) — 넘겨진 주소에서 없는 페이지
      expect(await redirectOf(`/gifts/with/${A.creatorId}`, who), `${who} id`).toBe(`/gifts/with/${HANDLE}`);
      expectNoRecord(await bodyOf(`/gifts/with/${A.creatorId}`, who), who, `${who} id 넘김 본문`);
    }
    expect(await redirectOf(`/gifts/with/${HANDLE}`, null)).toBe(`/login?next=/gifts/with/${HANDLE}`);
    expectNoRecord(await bodyOf(`/gifts/with/${HANDLE}`, null), null, "로그인 안 함 넘김 본문");
  });

  it("INV-F1·F2 (실패경로): 운영자 세션으로 함께한 시간 화면과 사진 주소를 열면 404", async () => {
    const orderNo = paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    expect((await upload(orderNo, "fanA", await jpegWithGps(640, 480))).status).toBe(200);
    for (const path of [`/gifts/with/${HANDLE}`, `/gifts/with/${A.creatorId}`]) await expectMissing(path, "operator", path, orderNo);
    const photo = await open(`/api/gifts/photo/${orderNo}`, "operator");
    expect(photo.status).toBe(404);
    expect(photo.headers.get("location")).toBeNull();
  });

  it("INV-F1: 크리에이터 ID 주소로 열면 링크 주소로 넘긴다 · 꼴이 틀린 주소는 없는 페이지", async () => {
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    expect(await redirectOf(`/gifts/with/${A.creatorId}`, "fanA")).toBe(`/gifts/with/${HANDLE}`);
    // 넘김 표시가 없는 주소에서는 ""(판정 함수가 아무 응답에나 경로를 돌려주지 않음을 같이 본다)
    expect(await redirectOf(`/gifts/with/${HANDLE}`, "fanA")).toBe("");
    const res = await open("/gifts/with/NOT-A-HANDLE", "fanA");
    expect(isNotFound(res.status, await res.text())).toBe(true);
  });
});

describe("「내 선물」 크리에이터별 묶음", () => {
  it("INV-J14 S14b: 크리에이터가 한 명이어도 보낸 선물은 넘기지 않고 묶음 하나 — 묶음 머리가 그 함께한 시간으로 간다(action-center INV-J14, 2026-10-21)", async () => {
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    const res = await open("/gifts", "fanA");
    expect(res.status).toBe(200);
    const page = await res.text();
    expect(visibleText(page)).toContain("보낸 선물");
    expect(page).toContain(`href="/gifts/with/${HANDLE}"`);
  });

  it("INV-F1 (실패경로): 이용 정지된 크리에이터는 링크 주소가 열리지 않으니 묶음 머리가 ID 주소로 가고, 그 주소는 열린다(확인 전은 공개라 링크 주소 그대로 — creator-verification INV-V22)", async () => {
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    psql(`insert into public.member_suspensions (profile_id, ground, reason, suspended_by) select '${A.id}', 'payment_abuse', '시험', id from public.profiles where login_id = 'fankkuk_admin'`);
    expect(await html("/gifts", "fanA")).toContain(`href="/gifts/with/${A.creatorId}"`);
    expect(visibleText(await html(`/gifts/with/${A.creatorId}`, "fanA"))).toContain(`${A.name}님과 함께한 시간`);
  });

  it("INV-J14 S14: 크리에이터가 둘이면 크리에이터마다 묶음 머리가 함께한 시간으로 간다", async () => {
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    paidOrder(fanA.userId, B.creatorId, "now() - interval '1 days'");
    const page = await html("/gifts", "fanA");
    expect(page).toContain(`href="/gifts/with/${HANDLE}"`);
    expect(page).toContain(`href="/gifts/with/${B.creatorId}"`);
  });
});

describe("다음 기념일 칸·선물 보내기 (INV-F5)", () => {
  function birthdayInDays(days: number): void {
    psql(
      `update public.creators set birthday_month = extract(month from public.receiving_today() + ${days})::smallint,
         birthday_day = extract(day from public.receiving_today() + ${days})::smallint where id = '${A.creatorId}'`,
    );
  }

  it("INV-F5 S5: 크리에이터가 쉬는 중이면 기념일 칸에 「선물 받기 재개: {날짜}」, 선물 보내기 버튼은 없다", async () => {
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    follow(fanA.userId);
    birthdayInDays(12);
    psql(`update public.creators set resume_on = public.receiving_today() + 5 where id = '${A.creatorId}'`);
    const resume = psql(`select to_char(public.receiving_today() + 5, 'FMMM"월" FMDD"일"')`);
    const page = await html(`/gifts/with/${HANDLE}`, "fanA");
    const text = visibleText(page);
    expect(text).toContain("생일 D-12");
    expect(text).toContain(`선물 받기 재개: ${resume}`);
    expect(page).not.toContain(`/gifts/new?creator=${A.creatorId}`);
  });

  it("INV-F5 (실패경로): 받는 중이면 같은 칸에 선물 보내기 버튼이 있고 「선물 받기 재개」는 없다", async () => {
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    follow(fanA.userId);
    birthdayInDays(12);
    const page = await html(`/gifts/with/${HANDLE}`, "fanA");
    expect(page).toContain(`href="/gifts/new?creator=${A.creatorId}"`);
    expect(visibleText(page)).not.toContain("선물 받기 재개");
  });

  it("INV-F5 (decline-block INV-D7): 크리에이터가 그 팬을 차단해도 버튼을 숨기지 않고 기록도 그대로다", async () => {
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    follow(fanA.userId);
    birthdayInDays(12);
    psql(`insert into public.creator_blocks (creator_id, sender_id) values ('${A.creatorId}', '${fanA.userId}')`);
    const page = await html(`/gifts/with/${HANDLE}`, "fanA");
    expect(page).toContain(`href="/gifts/new?creator=${A.creatorId}"`);
    expect(visibleText(page)).toMatch(/함께한 선물 1\s*개/);
    expect(visibleText(page)).not.toContain("차단");
  });
});

describe("「선물 보내기」 — 크리에이터 페이지와 같은 판정 (INV-F5)", () => {
  /** 화면의 보내기 자리: 「선물 보내기」 링크가 있는가 · 팔로우부터 해야 하는 버튼이 있는가. 팔로우 버튼 이름은 화면마다 하나로 정해져 있다 —
   *  크리에이터 페이지 = 「OO님 팔로우」(2026-10-25 재디자인, UX 명세 handle.md), 함께한 시간 = 「OO님 팔로우하고 선물 보내기」. 없는 페이지면 둘 다 없음. */
  async function sendSpot(path: string, followLabel: string): Promise<[boolean, boolean] | "missing"> {
    const res = await open(path, "fanA");
    const page = await res.text();
    if (isNotFound(res.status, page)) return "missing";
    expect(res.status, path).toBe(200);
    const followFirst = page.includes(`aria-label="${followLabel}"`);
    return [page.includes(`href="/gifts/new?creator=${A.creatorId}"`), followFirst];
  }
  const spotOf = (r: [boolean, boolean] | "missing"): [boolean, boolean] => (r === "missing" ? [false, false] : r);

  const states: { name: string; setup: () => void; expected: [boolean, boolean]; togetherPath: string }[] = [
    { name: "팔로우함·받는 중", setup: () => follow(fanA.userId), expected: [true, false], togetherPath: `/gifts/with/${HANDLE}` },
    { name: "팔로우 안 함", setup: () => undefined, expected: [false, true], togetherPath: `/gifts/with/${HANDLE}` },
    {
      name: "쉬는 중",
      setup: () => {
        follow(fanA.userId);
        psql(`update public.creators set resume_on = public.receiving_today() + 5 where id = '${A.creatorId}'`);
      },
      expected: [false, false],
      togetherPath: `/gifts/with/${HANDLE}`,
    },
    {
      // 이용 정지된 크리에이터 — 크리에이터 페이지가 없다. 함께한 시간은 ID 주소로 남고 버튼은 없다(확인 전은 공개 — creator-verification INV-V22)
      name: "이용 정지",
      setup: () => {
        follow(fanA.userId);
        psql(`insert into public.member_suspensions (profile_id, ground, reason, suspended_by) select '${A.id}', 'payment_abuse', '시험', id from public.profiles where login_id = 'fankkuk_admin'`);
      },
      expected: [false, false],
      togetherPath: `/gifts/with/${A.creatorId}`,
    },
  ];

  for (const st of states) {
    it(`INV-F5 (실패경로): ${st.name} — 함께한 시간과 크리에이터 페이지의 보내기 자리가 같다`, async () => {
      paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
      psql(
        `update public.creators set birthday_month = extract(month from public.receiving_today() + 12)::smallint,
           birthday_day = extract(day from public.receiving_today() + 12)::smallint where id = '${A.creatorId}'`,
      );
      st.setup();
      const creatorPage = spotOf(await sendSpot(`/${HANDLE}`, `${A.name}님 팔로우`));
      const together = await sendSpot(st.togetherPath, `${A.name}님 팔로우하고 선물 보내기`);
      expect(together, "함께한 시간은 기록이 있으니 열린다").not.toBe("missing");
      expect(creatorPage, "크리에이터 페이지").toEqual(st.expected);
      expect(together, "함께한 시간").toEqual(creatorPage);
    });
  }
});

describe("특별 카드 화면 (INV-F4)", () => {
  it("INV-F4 S4: 선물 10개 화면에 특별 꼬리표 「10번째 선물」이 딱 한 번", async () => {
    for (let i = 10; i >= 1; i--) paidOrder(fanA.userId, A.creatorId, `now() - interval '${i} days'`);
    const page = await html(`/gifts/with/${HANDLE}`, "fanA");
    // 카드 번호(「10번째 선물」)와 글자가 같아서, 강조 꼬리표 안에 든 것만 센다
    const tag = (label: string) => page.match(new RegExp(`class="tag tag--brand"[^>]*>${label}</span>`, "g"))?.length ?? 0;
    expect(tag(SPECIAL_MOMENT_TEXT.tenth)).toBe(1);
    expect(tag(SPECIAL_MOMENT_TEXT.thirtieth)).toBe(0);
  });
});

describe("화면에 금액·시각 없음 (INV-F6)", () => {
  it("INV-F6 S6 (실패경로): 원본 HTML 전체(스크립트 포함)에 등록 시각·상자 값 칸 이름과 ISO 시각 꼴이 없다", async () => {
    giftBoxes(fanA.userId, A.creatorId, 2);
    paidOrder(fanA.userId, A.creatorId, "now() - interval '3 days'");
    const page = await html(`/gifts/with/${HANDLE}`, "fanA");
    expect(page).toContain("함께한 시간");
    for (const leak of ["registered_at", "registeredAt", "price_krw", "priceKrw", "shipped_at", "replied_at"]) expect(page, leak).not.toContain(leak);
    expect(page).not.toMatch(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/);
  });

  it("INV-F6 S6 (실패경로): 출고 상자가 있는 기록 화면에도 상자 값이 나오지 않는다", async () => {
    giftBoxes(fanA.userId, A.creatorId, 2);
    const text = visibleText(await html(`/gifts/with/${HANDLE}`, "fanA"));
    expect(text).toContain("상자 2개");
    expect(text).not.toContain(BOX_PRICE);
    expect(text).not.toContain("6900");
    expect(text).not.toMatch(/\d{1,2}:\d{2}/);
  });
});

describe("사진 라우트 (INV-F2)", () => {
  it("INV-F2 S2b: 개발 서버로 올린 위치 정보 사진 — 저장 파일에 사진 정보가 없고, 본인은 짧은 서명 주소로 넘겨받아 연다", async () => {
    const orderNo = paidOrder(fanA.userId, A.creatorId, "now() - interval '1 day'");
    const before = new Set(allStoredObjects());
    const up = await upload(orderNo, "fanA", await jpegWithGps());
    expect(up.status).toBe(200);
    expect(up.headers.get("cache-control")).toBe("no-store");
    expect(await photoFiles(fanA.userId)).toHaveLength(1);
    // 모든 버킷을 통틀어 늘어난 파일은 선물 사진 webp 하나뿐이다 — 원본은 어디에도 저장되지 않는다
    const added = allStoredObjects().filter((o) => !before.has(o));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatch(new RegExp(`^gift-photos/${fanA.userId}/[0-9a-f-]{36}/[0-9a-f-]{36}\\.webp$`));
    const res = await open(`/api/gifts/photo/${orderNo}`, "fanA");
    expect(res.status).toBe(302);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const signed = res.headers.get("location") ?? "";
    expect(signed).toMatch(/\/storage\/v1\/object\/sign\/gift-photos\//);
    expect(signed).toMatch(/[?&]token=/);
    // 서명 주소의 토큰(JWT)을 풀어 유효 시간을 본다 — 짧게(60초 이하)
    const token = new URL(signed).searchParams.get("token") ?? "";
    const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { iat: number; exp: number };
    expect(claims.exp - claims.iat).toBeGreaterThan(0);
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(60);
    const img = await fetch(signed);
    expect(img.status).toBe(200);
    const meta = await sharp(Buffer.from(await img.arrayBuffer())).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    // 화면의 선물 카드에 사진이 나온다(본인 화면)
    expect(await html(`/gifts/with/${HANDLE}`, "fanA")).toContain(`/api/gifts/photo/${orderNo}?v=1`);
  });

  it("INV-F2 S2 (실패경로): 다른 팬·크리에이터가 사진 주소를 열면 404, 로그인 안 함은 401 — 서명 주소를 받지 못한다", async () => {
    const orderNo = paidOrder(fanA.userId, A.creatorId, "now() - interval '1 day'");
    expect((await upload(orderNo, "fanA", await jpegWithGps(640, 480))).status).toBe(200);
    for (const who of ["fanB", "creator"] as const) {
      const res = await open(`/api/gifts/photo/${orderNo}`, who);
      expect(res.status, who).toBe(404);
      expect(res.headers.get("location"), who).toBeNull();
    }
    const anon = await open(`/api/gifts/photo/${orderNo}`, null);
    expect(anon.status).toBe(401);
    expect(anon.headers.get("location")).toBeNull();
  });

  it("INV-F2 (실패경로): 다른 팬은 남의 주문에 사진을 올리거나 지울 수 없고, 다른 사이트에서 온 요청은 거부된다", async () => {
    const orderNo = paidOrder(fanA.userId, A.creatorId, "now() - interval '1 day'");
    expect((await upload(orderNo, "fanB", await jpegWithGps(640, 480))).status).toBe(404);
    expect((await upload(orderNo, null, await jpegWithGps(640, 480))).status).toBe(401);
    const cross = await fetch(`${APP}/api/gifts/photo/${orderNo}`, {
      method: "DELETE",
      headers: { origin: "https://evil.example", cookie: await cookieOf("fanA") },
    });
    expect(cross.status).toBe(403);
    expect(await photoFiles(fanA.userId)).toEqual([]);
    expect((await upload(orderNo, "fanA", await jpegWithGps(640, 480))).status).toBe(200);
    const del = await fetch(`${APP}/api/gifts/photo/${orderNo}`, { method: "DELETE", headers: { origin: APP, cookie: await cookieOf("fanB") } });
    expect(del.status).toBe(404);
    expect(await photoFiles(fanA.userId)).toHaveLength(1);
    const own = await fetch(`${APP}/api/gifts/photo/${orderNo}`, { method: "DELETE", headers: { origin: APP, cookie: await cookieOf("fanA") } });
    expect(own.status).toBe(200);
    expect(await photoFiles(fanA.userId)).toEqual([]);
  });

  it("INV-F2: 사진은 크리에이터 화면에 나오지 않는다 — 받은 선물 목록 응답에 사진 주소가 없다", async () => {
    const [box] = giftBoxes(fanA.userId, A.creatorId, 1);
    expect((await upload(box!.orderNo, "fanA", await jpegWithGps(640, 480))).status).toBe(200);
    const creatorClient = await signedInClient(A.login);
    const r = await creatorClient.rpc("my_received_boxes");
    expect(r.error).toBeNull();
    expect(JSON.stringify(r.data)).not.toMatch(/gift-photos|photo/);
    const page = await html("/creator/requests", "creator");
    expect(page).not.toContain("/api/gifts/photo/");
  });
});
