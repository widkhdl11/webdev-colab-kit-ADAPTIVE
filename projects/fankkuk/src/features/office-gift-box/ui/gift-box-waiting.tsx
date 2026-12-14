import { formatDateTime } from "@/shared/lib/format/datetime";
import a from "@/shared/ui/admin.module.css";
import { WAITING_STAGE_NAME, type WaitingGiftBox } from "../model/waiting-boxes";

// 「상자를 기다리는 선물함」 표 (revgift-box INV-GB27) — 선물함 입고·실측 화면 맨 위.
// 상자가 오면 송장의 6자리·보낸 사람과 맞춰 어느 선물함 상자인지 알아본다. 마감 오래된 순서는 DB 가 정한다.
// 칸: 크리에이터 · 선물함 · 단계 · 6자리 · 마감한 때 · 보낼 팬 · 보낸 상자(크리에이터가 적은 수) · 도착한 상자 · 실측한 선물. 팬 정보는 없다.

export function GiftBoxWaiting({ rows }: { rows: WaitingGiftBox[] }) {
  return (
    <section className={`${a.card} ${a.stack}`} aria-labelledby="gb-waiting">
      <div className={a.sectionH}>
        <h2 id="gb-waiting">상자를 기다리는 선물함</h2>
        {rows.length > 0 ? <span>{rows.length}개</span> : null}
      </div>
      {rows.length === 0 ? (
        <p className={a.sub}>상자를 기다리는 선물함이 없어요.</p>
      ) : (
        <div className={a.tblWrap}>
          <table className={a.tbl} style={{ minWidth: 960 }}>
            <caption className="sr-only">상자를 기다리는 선물함 목록</caption>
            <thead>
              <tr>
                <th scope="col">크리에이터</th>
                <th scope="col">선물함</th>
                <th scope="col">단계</th>
                <th scope="col">6자리</th>
                <th scope="col">마감한 때</th>
                <th scope="col" className={a.num}>
                  보낼 팬
                </th>
                <th scope="col" className={a.num}>
                  보낸 상자
                </th>
                <th scope="col" className={a.num}>
                  도착한 상자
                </th>
                <th scope="col" className={a.num}>
                  실측한 선물
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td>{b.creatorName}</td>
                  <td>{b.name}</td>
                  <td className={a.nowrap}>
                    <span className={a.tag}>{WAITING_STAGE_NAME[b.status]}</span>
                  </td>
                  <td className={`${a.mono} ${a.nowrap}`}>{b.inboundCode ?? "—"}</td>
                  <td className={`${a.mono} ${a.nowrap}`}>{b.closedAt ? formatDateTime(b.closedAt) : "—"}</td>
                  <td className={a.num}>{b.fanCount}</td>
                  <td className={a.num}>{b.cartonCount ?? "—"}</td>
                  <td className={a.num}>{b.cartonsReceived}</td>
                  <td className={a.num}>
                    {b.measuredCount}/{b.fanCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
