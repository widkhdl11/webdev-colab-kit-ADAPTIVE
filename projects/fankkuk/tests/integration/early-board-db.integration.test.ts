import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readEarlyBoard } from "@/entities/revgift-box/api/read-early-board";
import { earlyBoardState, earlySeatsLeft } from "@/widgets/home/model/early-board";
import { CV, createCvAccounts, dropCvAccounts, resetCv, revoke, verifyVia } from "./creator-verification-helpers";
import { anonClient, psql, SEED, signedInClient, whileSuspended } from "./helpers";

// 메인 초기 크리에이터 판의 공개 읽기(revgift-box INV-GB24 — 결정 카드 fankkuk-20261207-4-d2 「추천대로」, 2026-12-08).
// 판은 누구나 — 로그인하지 않은 사람도 — 읽고, 돌려주는 값은 한도·찬 자리 수·찾기 목록에 나오는 초기 크리에이터 ID(순번 순서)뿐이다.
// 순번 표·카운터 표를 시험 동안 바꾸므로 처음 값을 그대로 저장해 두었다가 되돌린다. 한도는 DB 규칙 함수에서 읽는다(숫자를 박지 않는다).

const ids = [CV.ggul, CV.summer, CV.haru].map((a) => `'${a.creatorId}'`).join(", ");
let savedRanks = "[]";
let savedCounter = "0";
let max = 0;

/** 순번 표를 주어진 줄만으로, 카운터를 lastRank 로 */
function setBoard(rows: readonly { creatorId: string; rank: number }[], lastRank: number): void {
  const insert = rows.length
    ? `insert into public.early_creators (creator_id, rank, granted_at) values ${rows.map((r) => `('${r.creatorId}', ${r.rank}, now())`).join(", ")};`
    : "";
  psql(`begin; delete from public.early_creators; ${insert} update public.early_creator_counter set last_rank = ${lastRank}; commit;`);
}

beforeAll(() => {
  createCvAccounts();
  resetCv();
  savedRanks = psql("select coalesce(json_agg(e order by e.rank), '[]') from public.early_creators e");
  savedCounter = psql("select last_rank from public.early_creator_counter");
  max = Number(psql("select public.revgift_box_rules() ->> 'early_max_rank'"));
});

afterAll(() => {
  psql(
    `begin; delete from public.early_creators; insert into public.early_creators select * from json_populate_recordset(null::public.early_creators, '${savedRanks}'); update public.early_creator_counter set last_rank = ${savedCounter}; commit;`,
  );
  psql(`update public.creators set searchable = true, withdrawn_at = null where id in (${ids})`);
  dropCvAccounts();
});

describe("메인 초기 크리에이터 판 공개 읽기 (INV-GB24)", () => {
  it("INV-GB24 S24: 순번 1 노출 꺼짐 · 2 노출 켜짐 · 3 탈퇴 → 찬 자리 3, 목록은 2번 하나. 숨은 크리에이터를 팔로우한 팬이 읽어도 같고, 노출을 켜면 순번 순서대로 들어온다", async () => {
    psql(
      `update public.creators set searchable = (id <> '${CV.summer.creatorId}'), withdrawn_at = case when id = '${CV.haru.creatorId}' then now() else null end where id in (${ids})`,
    );
    setBoard(
      [
        { creatorId: CV.summer.creatorId, rank: 1 },
        { creatorId: CV.ggul.creatorId, rank: 2 },
        { creatorId: CV.haru.creatorId, rank: 3 },
      ],
      3,
    );
    // 별빛이 노출을 끈 여름밤을 팔로우 — 찾기 목록(list_creators)은 팔로우한 사람에게 보여 주지만 판은 예외를 두지 않는다
    psql(`insert into public.follows (fan_id, creator_id) values ('${SEED.fanId}', '${CV.summer.creatorId}') on conflict do nothing`);

    const guest = await readEarlyBoard(anonClient());
    expect(guest).toEqual({ max, taken: 3, ids: [CV.ggul.creatorId] });
    expect(await readEarlyBoard(await signedInClient("byeolbit_fan"))).toEqual(guest);
    expect(await readEarlyBoard(await signedInClient(CV.summer.login))).toEqual(guest);

    psql(`update public.creators set searchable = true where id = '${CV.summer.creatorId}'`);
    expect((await readEarlyBoard(anonClient())).ids).toEqual([CV.summer.creatorId, CV.ggul.creatorId]);
  });

  it("INV-GB24 S24 (숨는 조건 더): 이용 정지된 초기 크리에이터와 사칭으로 채널 인증이 취소된 초기 크리에이터는 목록에서 빠지고 찬 자리 수에만 남는다", async () => {
    psql(`update public.creators set searchable = true, withdrawn_at = null where id in (${ids})`);
    // 여름밤 — 채널 인증 뒤 「채널 주인이 아님」으로 취소(사칭 제재). 하루시험 — 이용 정지. 둘을 다른 사람에게 걸어 조건마다 따로 붙든다
    await verifyVia("summer", "https://www.youtube.com/@cvt-early-board");
    expect((await revoke(CV.summer.creatorId, "not_owner_confirmed")).error).toBeNull();
    setBoard(
      [
        { creatorId: CV.ggul.creatorId, rank: 1 },
        { creatorId: CV.summer.creatorId, rank: 2 },
        { creatorId: CV.haru.creatorId, rank: 3 },
      ],
      3,
    );
    await whileSuspended(CV.haru.id, async () => {
      expect(await readEarlyBoard(anonClient())).toEqual({ max, taken: 3, ids: [CV.ggul.creatorId] });
    });
    // 정지가 풀리면 하루시험만 돌아온다 — 제재는 그대로
    expect((await readEarlyBoard(anonClient())).ids).toEqual([CV.ggul.creatorId, CV.haru.creatorId]);
    resetCv();
  });

  it("INV-GB24 S24b (실패경로): 손님·초기 크리에이터 본인도 순번 표·카운터 표·월 사용 표를 직접 못 읽고, 판 읽기 결과에는 순번 숫자·받은 시각·사용량 칸이 없다", async () => {
    psql(`update public.creators set searchable = true, withdrawn_at = null where id in (${ids})`);
    setBoard([{ creatorId: CV.ggul.creatorId, rank: 1 }], 1);
    const clients = [anonClient(), await signedInClient(CV.ggul.login)];
    for (const client of clients) {
      for (const table of ["early_creators", "early_creator_counter", "early_creator_monthly_usage"]) {
        const direct = await client.from(table).select("*");
        expect(direct.error, `${table} 를 직접 읽었다`).not.toBeNull();
      }
    }
    const raw = await anonClient().rpc("early_creator_board");
    expect(raw.error).toBeNull();
    expect(raw.data).toHaveLength(1);
    expect(Object.keys((raw.data as Record<string, unknown>[])[0] ?? {}).sort()).toEqual(["ids", "max_seats", "taken"]);
  });

  it("INV-GB24 S24c (경계): 찬 자리 0 · 한도−1 · 한도 → 남은 자리 한도 · 1 · 0, 화면 상태 empty · open · full", async () => {
    const seen: [number, number, string][] = [];
    for (const last of [0, max - 1, max]) {
      setBoard([], last);
      const board = await readEarlyBoard(anonClient());
      seen.push([board.taken, earlySeatsLeft(board), earlyBoardState(board)]);
    }
    expect(seen).toEqual([
      [0, max, "empty"],
      [max - 1, 1, "open"],
      [max, 0, "full"],
    ]);
  });
});
