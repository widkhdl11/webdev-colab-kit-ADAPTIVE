import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  readCreatorLooks,
  readCreatorSearchLooks,
} from "@/entities/creator/api/creator-reads";
import {
  CV,
  createCvAccounts,
  dropCvAccounts,
  resetCv,
  revoke,
  verifyVia,
} from "./creator-verification-helpers";
import { anonClient, psql, signedInClient } from "./helpers";

// 크리에이터 찾기 카드의 꾸민 모양(find_creators_look, 2026-10-16) — 카드 목록(find_creators)과 같은 사람만, 공개 칸 셋만.
// 크리에이터는 본인 확인 시험 계정(cvt_*). 확인은 실제 신청 → 코드 올림 → 운영자 승인 함수로 만든다.

const A = CV.haru;
const B = CV.summer;
const IDS = [A.creatorId, B.creatorId].map((id) => `'${id}'`).join(", ");
const BG = `${A.creatorId}/bg-3.webp`;
const SYM = `${A.creatorId}/sym-2.webp`;

function resetLook(): void {
  psql(
    `update public.creators set fan_name = null, bg_path = null, symbol_path = null, searchable = true where id in (${IDS});`,
  );
}

beforeAll(() => {
  createCvAccounts();
});
beforeEach(() => {
  resetCv();
  resetLook();
});
afterAll(() => {
  resetLook();
  resetCv();
  dropCvAccounts();
});

describe("크리에이터 찾기 카드의 꾸민 모양", () => {
  it("본인 확인을 마치고 찾기 노출을 켠 크리에이터의 배경사진·팬덤 심볼·팬덤 이름이 로그인 없이 읽힌다", async () => {
    await verifyVia("haru", "https://www.youtube.com/@cvt-look-a");
    psql(
      `update public.creators set fan_name = '하루별', bg_version = 3, bg_path = '${BG}', symbol_version = 2, symbol_rights_at = now(), symbol_path = '${SYM}' where id = '${A.creatorId}';`,
    );
    const looks = await readCreatorSearchLooks(anonClient());
    expect(looks[A.creatorId]).toEqual({
      bgPath: BG,
      symbolPath: SYM,
      fanName: "하루별",
    });
  });

  it("creator-verification INV-V22 (S22): 채널 인증 전이어도 찾기에 나오므로 꾸민 모양도 읽힌다 — 인증은 선물 받기 조건이지 보이는 조건이 아니다", async () => {
    psql(
      `update public.creators set fan_name = '여름단' where id = '${B.creatorId}';`,
    );
    const looks = await readCreatorSearchLooks(anonClient());
    expect(looks[B.creatorId]).toEqual({
      bgPath: null,
      symbolPath: null,
      fanName: "여름단",
    });
  });

  it("creator-verification INV-V10 (실패경로): 「채널 주인 아님(문의 확인)」으로 승인이 취소되면 찾기·팔로우 목록 어디에도 나오지 않는다", async () => {
    await verifyVia("haru", "https://www.youtube.com/@cvt-look-a");
    psql(
      `update public.creators set fan_name = '하루별' where id = '${A.creatorId}';`,
    );
    expect((await readCreatorSearchLooks(anonClient()))[A.creatorId]).toBeDefined();
    expect((await revoke(A.creatorId, "not_owner_confirmed")).error).toBeNull();
    expect(
      (await readCreatorSearchLooks(anonClient()))[A.creatorId],
    ).toBeUndefined();
    const looks = await readCreatorLooks(await signedInClient("byeolbit_fan"), [
      A.creatorId,
    ]);
    expect(looks[A.creatorId]).toBeUndefined();
  });

  it("찾기 노출을 끄면 나오지 않는다 — 카드 목록과 같은 사람만", async () => {
    await verifyVia("haru", "https://www.youtube.com/@cvt-look-a");
    psql(
      `update public.creators set searchable = false where id = '${A.creatorId}';`,
    );
    expect(
      (await readCreatorSearchLooks(anonClient()))[A.creatorId],
    ).toBeUndefined();
    const cards = await anonClient().rpc("find_creators");
    expect(
      (cards.data as { id: string }[]).some((r) => r.id === A.creatorId),
    ).toBe(false);
  });

  it("팔로우 목록용 creator_looks — 찾기 노출을 꺼도 꾸민 모양이 나온다(로그인한 사람). 인증 전 크리에이터도 나온다(INV-V22)", async () => {
    await verifyVia("haru", "https://www.youtube.com/@cvt-look-a");
    psql(
      `update public.creators set fan_name = '하루별', searchable = false where id = '${A.creatorId}';`,
    );
    const looks = await readCreatorLooks(await signedInClient("byeolbit_fan"), [
      A.creatorId,
      B.creatorId,
    ]);
    expect(looks[A.creatorId]).toEqual({
      bgPath: null,
      symbolPath: null,
      fanName: "하루별",
    });
    // INV-V22: 인증 전(B)도 나온다 — 꾸미지 않았으면 빈 값
    expect(looks[B.creatorId]).toEqual({
      bgPath: null,
      symbolPath: null,
      fanName: null,
    });
  });

  it("creator_looks 는 로그인하지 않으면 부를 수 없다", async () => {
    const { error } = await anonClient().rpc("creator_looks", {
      p_ids: [A.creatorId],
    });
    expect(error).not.toBeNull();
  });

  it("creator_looks 는 넘긴 id 만 돌려준다", async () => {
    await verifyVia("haru", "https://www.youtube.com/@cvt-look-a");
    const looks = await readCreatorLooks(await signedInClient("byeolbit_fan"), [
      B.creatorId,
    ]);
    // 확인된 A 는 넘기지 않았으니 없고, 넘긴 B(인증 전, INV-V22)만 있다
    expect(Object.keys(looks)).toEqual([B.creatorId]);
  });

  it("creator_looks 는 한 번에 200개까지 — 201개면 거부, 앱은 나눠 불러 201개도 읽는다", async () => {
    await verifyVia("haru", "https://www.youtube.com/@cvt-look-a");
    psql(
      `update public.creators set fan_name = '하루별' where id = '${A.creatorId}';`,
    );
    const fillers = Array.from(
      { length: 200 },
      (_, i) => `00000000-0000-4000-9000-${String(i).padStart(12, "0")}`,
    );
    const client = await signedInClient("byeolbit_fan");
    const direct = await client.rpc("creator_looks", {
      p_ids: [...fillers, A.creatorId],
    });
    expect(direct.error?.code).toBe("22023");
    expect(
      (
        await client.rpc("creator_looks", {
          p_ids: [...fillers.slice(1), A.creatorId],
        })
      ).error,
    ).toBeNull();
    const looks = await readCreatorLooks(client, [...fillers, A.creatorId]);
    expect(looks[A.creatorId]?.fanName).toBe("하루별");
  });

  it("돌려주는 칸은 id·배경사진·심볼·팬덤 이름 넷뿐이다", async () => {
    await verifyVia("haru", "https://www.youtube.com/@cvt-look-a");
    const { data, error } = await anonClient().rpc("find_creators_look");
    expect(error).toBeNull();
    const row = (data as Record<string, unknown>[]).find(
      (r) => r.id === A.creatorId,
    );
    expect(Object.keys(row ?? {}).sort()).toEqual([
      "bg_path",
      "fan_name",
      "id",
      "symbol_path",
    ]);
  });
});
