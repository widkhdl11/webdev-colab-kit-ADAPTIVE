"use client";

import { useState, type ReactNode } from "react";
import { formatDate, formatStamp } from "@/shared/lib/format/datetime";
import a from "@/shared/ui/admin.module.css";
import { fetchStagePage } from "../api/post-stage-client";
import {
  KIND_LABEL,
  NEXT_STEP_TEXT,
  STATE_LABEL,
  TIER_LABEL,
} from "../model/office-labels";
import {
  appendPage,
  groupByDay,
  type StageKey,
  type StagePage,
  type StageRow,
} from "../model/stage-list";
import s from "./stage-list-table.module.css";

// 작업대 단계별 목록 (office-workflow INV-W18). 그 단계에 든 날(입고 대기는 결제일)로 묶고 오래된 날을 위에 둔다.
// 직원·대표 모두 같은 목록을 본다. 줄 버튼은 action 으로 받는다 — 대표에게만 넘긴다(대표인지는 DB 가 다시 본다).
// 한 번에 100줄 — 전체 건수를 머리에 보이고, 남은 줄은 「더 보기」로 읽는다(말없이 잘리지 않는다).

type Columns = "inbound" | "work";

type Props = {
  stage: StageKey;
  title: string;
  /** 서버가 처음 그릴 때 읽은 첫 쪽. null = 읽지 못함 */
  initial: StagePage | null;
  empty: string;
  columns: Columns;
  /** 「지금 못 나가는 상자」처럼 다음 할 일을 이유로 보일 때 */
  showReason?: boolean;
  action?: (row: StageRow) => ReactNode;
};

function stateText(row: StageRow): string {
  return row.state === "no_waybill" ? "송장 대기" : STATE_LABEL[row.state].text;
}

export function StageListTable({
  stage,
  title,
  initial,
  empty,
  columns,
  showReason = false,
  action,
}: Props) {
  const [page, setPage] = useState<StagePage | null>(initial);
  const [seenInitial, setSeenInitial] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 화면을 다시 읽으면(router.refresh) 서버가 새로 준 첫 쪽으로 맞춘다
  if (initial !== seenInitial) {
    setSeenInitial(initial);
    setPage(initial);
    setError(null);
  }

  async function more() {
    if (!page || loading) return;
    setLoading(true);
    setError(null);
    const next = await fetchStagePage(stage, page.rows.length);
    setLoading(false);
    if (!next.ok) {
      setError(next.message);
      return;
    }
    // 읽는 사이 화면을 다시 읽었으면(refresh) 새 첫 쪽 위에 붙인다 — 요청 전 목록으로 덮어쓰지 않는다
    setPage((current) => (current ? appendPage(current, next.page) : current));
  }

  const headingId = `stage-${stage}`;
  const withAction = action !== undefined;
  const span =
    (columns === "inbound" ? 6 : 7) +
    (showReason ? 1 : 0) +
    (withAction ? 1 : 0);

  return (
    <section className={s.block} aria-labelledby={headingId}>
      <div className={s.head}>
        <h2 id={headingId}>{title}</h2>
        {page && <span className={s.count}>{page.total}건</span>}
      </div>

      {!page ? (
        <p className={a.hint}>
          목록을 읽지 못했어요. 스캔 작업은 그대로 할 수 있어요. 새로고침하면
          다시 읽어요.
        </p>
      ) : page.total === 0 ? (
        <p className={a.hint}>{empty}</p>
      ) : (
        <>
          <div className={a.tblWrap}>
            <table className={`${a.tbl} ${s.tbl}`}>
              <thead>
                <tr>
                  <th scope="col">주문번호</th>
                  <th scope="col">종류</th>
                  <th scope="col">보낸 사람</th>
                  <th scope="col">받는 사람</th>
                  {columns === "inbound" ? (
                    <th scope="col">신고 크기</th>
                  ) : (
                    <th scope="col">지금 단계</th>
                  )}
                  <th scope="col">물품</th>
                  {columns === "work" && <th scope="col">들어온 시각</th>}
                  {showReason && <th scope="col">못 나가는 이유</th>}
                  {withAction && (
                    <th scope="col">
                      <span className="sr-only">할 일</span>
                    </th>
                  )}
                </tr>
              </thead>
              {groupByDay(page.rows).map((group) => (
                <tbody key={group.day ?? "undated"}>
                  <tr className={s.dayRow}>
                    <th scope="rowgroup" colSpan={span}>
                      {group.day ? formatDate(group.day) : "날짜 없음"}{" "}
                      <span className={a.faint}>· {group.rows.length}건</span>
                    </th>
                  </tr>
                  {group.rows.map((row) => (
                    <tr key={row.qr ?? row.orderNo}>
                      <td className={s.nowrap}>
                        <span className={a.mono}>{row.orderNo}</span>
                        {row.qr && (
                          <span className={`${a.mono} ${s.qr}`}>{row.qr}</span>
                        )}
                      </td>
                      <td className={s.nowrap}>{KIND_LABEL[row.kind]}</td>
                      <td className={s.text}>{row.sender ?? "—"}</td>
                      <td className={s.text}>{row.receiver ?? "—"}</td>
                      {columns === "inbound" ? (
                        <td className={s.nowrap}>
                          {row.tier ? TIER_LABEL[row.tier] : "—"}
                        </td>
                      ) : (
                        <td className={s.nowrap}>{stateText(row)}</td>
                      )}
                      <td className={s.text}>{row.item ?? "—"}</td>
                      {columns === "work" && (
                        <td className={`${a.mono} ${s.nowrap}`}>
                          {row.enteredAt ? formatStamp(row.enteredAt) : "—"}
                        </td>
                      )}
                      {showReason && (
                        <td className={s.text}>
                          {NEXT_STEP_TEXT[row.nextStep] || "—"}
                        </td>
                      )}
                      {withAction && <td className={s.act}>{action(row)}</td>}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          {page.rows.length < page.total && (
            <div className={s.more}>
              <button
                type="button"
                className={`${a.btn} ${a.btnLine} ${a.btnSm}`}
                onClick={() => void more()}
                aria-disabled={loading}
              >
                {loading
                  ? "읽는 중…"
                  : `더 보기 (${page.rows.length}/${page.total}건)`}
              </button>
              <div role="status">
                {error && (
                  <p className={a.errorLine}>
                    <span className={a.errorMark} aria-hidden="true">
                      !
                    </span>
                    {error}
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** 스캔 칸 바로 밑의 건수 한 줄(INV-W18 · 일 설계 e — 상자를 열어도, 목록이 길어도 늘 보인다). 못 읽은 목록은 뺀다 */
export function StageCountLine({
  items,
}: {
  items: { label: string; page: StagePage | null }[];
}) {
  const known = items.filter(
    (i): i is { label: string; page: StagePage } => i.page !== null,
  );
  if (known.length === 0) return null;
  return (
    <p className={s.countLine}>
      {known.map((i, n) => (
        <span key={i.label}>
          {n > 0 && <span className={s.sep} aria-hidden="true" />}
          {i.label} <strong>{i.page.total}건</strong>
        </span>
      ))}
    </p>
  );
}
