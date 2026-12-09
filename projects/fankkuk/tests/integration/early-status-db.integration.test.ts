import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readMyEarlyStatus } from "@/entities/revgift-box/api/read-early-status";
import { CV, createCvAccounts, dropCvAccounts, resetCv } from "./creator-verification-helpers";
import { anonClient, psql, signedInClient } from "./helpers";

// 초기 크리에이터 본인 혜택 상태 읽기(revgift-box INV-GB25 — 결정 카드 fankkuk-20261210-2-d1 「추천대로」, 2026-12-10).
// 인자 없는 함수가 로그인 계정만 보고 순번·이번 달 남은 건수·한도·초기 서비스료를 돌려준다. 혜택 기간 밖이면 null.
// 순번 표·월 사용 표를 시험 동안 바꾸므로 처음 값을 저장해 두었다가 되돌린다. 한도·서비스료는 DB 에서 읽는다(숫자를 박지 않는다).

const ids = [CV.ggul, CV.summer, CV.haru].map((a) => `'${a.creatorId}'`).join(", ");
const KST_MONTH = "date_trunc('month', now() at time zone 'Asia/Seoul')::date";
let savedRanks = "[]";
let savedUsage = "[]";
let monthly = 0;
let fee = 0;

function setRanks(rows: readonly { creatorId: string; rank: number }[]): void {
  const insert = rows.length
    ? `insert into public.early_creators (creator_id, rank, granted_at) values ${rows.map((r) => `('${r.creatorId}', ${r.rank}, now() - interval '1 day')`).join(", ")};`
    : "";
  psql(`begin; delete from public.early_creators; ${insert} commit;`);
}

function setUsage(creatorId: string, month: string, used: number): void {
  psql(
    `insert into public.early_creator_monthly_usage (creator_id, month, used) values ('${creatorId}', ${month}, ${used}) on conflict (creator_id, month) do update set used = excluded.used`,
  );
}

beforeAll(() => {
  createCvAccounts();
  resetCv();
  savedRanks = psql("select coalesce(json_agg(e order by e.rank), '[]') from public.early_creators e");
  savedUsage = psql(`select coalesce(json_agg(u), '[]') from public.early_creator_monthly_usage u where u.creator_id in (${ids})`);
  monthly = Number(psql("select public.revgift_box_rules() ->> 'early_monthly_lines'"));
  fee = Number(psql("select box_early_service_fee_krw from public.pricing_settings"));
  psql(`delete from public.early_creator_monthly_usage where creator_id in (${ids})`);
});

afterAll(() => {
  psql(
    `begin; delete from public.early_creators; insert into public.early_creators select * from json_populate_recordset(null::public.early_creators, '${savedRanks}');
     delete from public.early_creator_monthly_usage where creator_id in (${ids});
     insert into public.early_creator_monthly_usage select * from json_populate_recordset(null::public.early_creator_monthly_usage, '${savedUsage}'); commit;`,
  );
  psql(`update public.creators set withdrawn_at = null where id in (${ids})`);
  dropCvAccounts();
});

describe("초기 크리에이터 본인 혜택 상태 읽기 (INV-GB25)", () => {
  it("INV-GB25 S25: 순번 3번 · 이번 달 사용 3 → 순번 3 · 남은 한도−3 · 한도 · 초기 서비스료. 사용 줄이 없으면 남은 건수는 한도", async () => {
    setRanks([
      { creatorId: CV.ggul.creatorId, rank: 3 },
      { creatorId: CV.summer.creatorId, rank: 4 },
    ]);
    setUsage(CV.ggul.creatorId, KST_MONTH, 3);
    const ggul = await signedInClient(CV.ggul.login);
    expect(await readMyEarlyStatus(ggul)).toEqual({ rank: 3, left: monthly - 3, monthly, feeKrw: fee });
    // 여름밤은 사용 줄이 없다 — 남은 건수는 한도. 꿀단지의 사용량이 섞이지 않는다
    expect(await readMyEarlyStatus(await signedInClient(CV.summer.login))).toEqual({ rank: 4, left: monthly, monthly, feeKrw: fee });
  });

  it("INV-GB25 S25b (경계): 이번 달 사용이 한도면 남은 0(없음이 아니다). 지난달 사용이 한도여도 이번 달 줄이 없으면 남은 건수는 한도", async () => {
    setRanks([
      { creatorId: CV.ggul.creatorId, rank: 3 },
      { creatorId: CV.summer.creatorId, rank: 4 },
    ]);
    setUsage(CV.ggul.creatorId, KST_MONTH, monthly);
    psql(`delete from public.early_creator_monthly_usage where creator_id = '${CV.summer.creatorId}'`);
    setUsage(CV.summer.creatorId, `(${KST_MONTH} - interval '1 month')::date`, monthly);
    expect(await readMyEarlyStatus(await signedInClient(CV.ggul.login))).toEqual({ rank: 3, left: 0, monthly, feeKrw: fee });
    expect(await readMyEarlyStatus(await signedInClient(CV.summer.login))).toEqual({ rank: 4, left: monthly, monthly, feeKrw: fee });
  });

  it("INV-GB25 S25c (실패경로): 순번 없는 크리에이터 · 팬 · 탈퇴한 초기 크리에이터는 null, 손님은 실행 권한이 없다", async () => {
    setRanks([
      { creatorId: CV.ggul.creatorId, rank: 3 },
      { creatorId: CV.haru.creatorId, rank: 5 },
    ]);
    // 순번 없는 크리에이터(여름밤)
    expect(await readMyEarlyStatus(await signedInClient(CV.summer.login))).toBeNull();
    // 팬
    expect(await readMyEarlyStatus(await signedInClient("byeolbit_fan"))).toBeNull();
    // 탈퇴한 초기 크리에이터 — 로그인 세션을 먼저 만들고 탈퇴 시각을 넣는다(혜택은 계정을 유지하는 동안, INV-GB14)
    const haru = await signedInClient(CV.haru.login);
    expect(await readMyEarlyStatus(haru)).toMatchObject({ rank: 5 });
    psql(`update public.creators set withdrawn_at = now() - interval '1 minute' where id = '${CV.haru.creatorId}'`);
    expect(await readMyEarlyStatus(haru)).toBeNull();
    psql(`update public.creators set withdrawn_at = null where id = '${CV.haru.creatorId}'`);
    // 손님
    const guest = await anonClient().rpc("my_early_creator_status");
    expect(guest.error).not.toBeNull();
    expect(guest.data).toBeNull();
  });

  it("INV-GB25 S25d (실패경로): 다른 크리에이터의 ID 를 넣어 부를 길이 없고, 돌려받는 칸은 넷뿐이다 — 순번 표·월 사용 표는 여전히 직접 못 읽는다", async () => {
    setRanks([{ creatorId: CV.ggul.creatorId, rank: 3 }]);
    const summer = await signedInClient(CV.summer.login);
    const withArg = await summer.rpc("my_early_creator_status", { p_creator_id: CV.ggul.creatorId });
    expect(withArg.error).not.toBeNull();
    expect(withArg.data).toBeNull();
    const raw = await (await signedInClient(CV.ggul.login)).rpc("my_early_creator_status");
    expect(raw.error).toBeNull();
    expect(Object.keys((raw.data ?? {}) as Record<string, unknown>).sort()).toEqual(["early_fee_krw", "left_lines", "monthly_lines", "rank"]);
    for (const table of ["early_creators", "early_creator_monthly_usage"]) {
      expect((await summer.from(table).select("*")).error, `${table} 를 직접 읽었다`).not.toBeNull();
    }
  });
});
