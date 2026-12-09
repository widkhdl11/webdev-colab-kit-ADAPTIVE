"use client";

import Link from "next/link";
import { useState } from "react";
import type { VerificationAction, VerificationEvent } from "@/entities/creator/model/admin-creator";
import { eventReasonLabel, platformLabel, type AdminVerification } from "@/entities/creator/model/creator-verification";
import { giftLinkText } from "@/entities/creator/model/gift-link-match";
import type { AdminMemberDetail } from "@/entities/member/model/admin-member";
import { SUSPENSION_GROUND_LABEL, type MemberAction, type MemberSuspension } from "@/entities/member/model/suspension";
import { SuspensionDialog } from "@/features/admin-member-suspend/ui/suspension-dialog";
import { WithdrawMemberButton } from "@/features/admin-account-withdraw/ui/withdraw-member-button";
import { ApproveButton } from "@/features/admin-creator-verify/ui/approve-button";
import { RejectButton } from "@/features/admin-creator-verify/ui/reject-button";
import { PhoneCell } from "@/features/admin-phone-reveal/ui/phone-cell";
import { formatDotDate, formatStamp } from "@/shared/lib/format/datetime";
import a from "@/shared/ui/admin.module.css";
import { formatDayTime, LinkText, NO_NICKNAME, ROLE_LABEL, SignatureTag, VerificationTag } from "./member-cells";
import m from "./members-panel.module.css";

// 운영자 「회원 상세」 (member-admin INV-MA5). 기본 정보(목록과 같은 칸) · 선물·문의 건수와 그 목록으로 가는 링크(INV-MA6 의 ?member=) ·
// 조치(이미 있는 기능을 그대로 부른다 — 채널 인증 승인·반려는 직원도, 회원 탈퇴 처리는 대표만) · 조치 기록(지금 있는 채널 인증 처리 기록).
// 이용 정지·해제(member-suspension INV-MS1)도 대표만 — 직원 화면에는 탈퇴·정지 버튼을 그리지 않는다. 조치 기록은 채널 인증 처리와 정지·해제를 시각순으로 모은다. 「최근 로그인」은 대표에게만(INV-MA2). 휴대폰은 크리에이터만, 가린 번호 + 대표의 「보기」(admin-console INV-K14).

type Props = {
  member: AdminMemberDetail;
  isOwner: boolean;
  /** 운영자 확인을 기다리는 채널 인증 요청(크리에이터만). 없으면 null */
  pending: AdminVerification | null;
  /** 이 크리에이터의 채널 인증 처리 기록 — 최근 것부터 */
  events: readonly VerificationEvent[];
  /** 가린 휴대폰 번호(크리에이터만). 없으면 null */
  phoneMasked: string | null;
  /** 지금 이용 정지 상태. 정지 중이 아니면 null */
  suspension: MemberSuspension | null;
  /** 정지·해제 조치 기록 — 최근 것부터 */
  actions: readonly MemberAction[];
};

type LogRow = { at: string; actor: string; label: string; reason: string | null; memo: string };

/** 채널 인증 처리 기록과 정지·해제 기록을 한 표로 — 최근 것부터 */
function logRows(events: readonly VerificationEvent[], actions: readonly MemberAction[]): LogRow[] {
  const fromEvents = events.map((e) => ({ at: e.at, actor: e.actorNickname, label: ACTION_LABEL[e.action], reason: eventReasonLabel(e.action, e.reasonCode), memo: e.reason }));
  const fromActions = actions.map((x) => ({
    at: x.at,
    actor: x.actorNickname,
    label: x.action === "suspend" ? "이용 정지" : "정지 해제",
    reason: x.ground ? SUSPENSION_GROUND_LABEL[x.ground] : null,
    memo: x.reason,
  }));
  return [...fromEvents, ...fromActions].sort((p, q) => (p.at < q.at ? 1 : p.at > q.at ? -1 : 0));
}

const ACTION_LABEL: Record<VerificationAction, string> = {
  approve: "채널 인증 승인",
  reject: "채널 인증 반려",
  close: "채널 인증 닫힘",
  revoke: "승인 취소",
  recheck_found: "재확인 · 링크 있음",
  recheck_missing: "재확인 · 링크 없음",
};

export function MemberDetail({ member, isOwner, pending, events, phoneMasked, suspension, actions }: Props) {
  const [done, setDone] = useState<string | null>(null);
  const name = member.nickname ?? NO_NICKNAME;
  const memberQuery = `?member=${member.id}`;
  const rows = logRows(events, actions);

  return (
    <>
      <div className={a.pageHead}>
        <div>
          <p>
            <Link className={a.link} href="/admin/members">
              회원
            </Link>
          </p>
          <h1>{name}</h1>
        </div>
      </div>

      <p role="status" className={a.doneLine}>
        {done}
      </p>

      <div className={a.stack}>
        <section aria-labelledby="h-member-info" className={a.card}>
          <div className={a.sectionH}>
            <h2 id="h-member-info">기본 정보</h2>
          </div>
          <dl className={a.kv}>
            <dt>아이디</dt>
            <dd className={`${a.mono} ${m.who}`}>{member.loginId}</dd>
            <dt>구분</dt>
            <dd>{ROLE_LABEL[member.role]}</dd>
            <dt>가입일</dt>
            <dd className={a.mono}>{formatDotDate(member.joinedAt)}</dd>
            {isOwner && (
              <>
                <dt>최근 로그인</dt>
                <dd className={a.mono}>{member.lastSignInAt ? formatDayTime(member.lastSignInAt) : "—"}</dd>
              </>
            )}
            <dt>상태</dt>
            <dd>
              {suspension ? (
                <>
                  <span className={`${a.tag} ${a.tagWarn}`}>이용 정지</span>{" "}
                  <span className={a.sub}>
                    {formatDayTime(suspension.suspendedAt)} · {SUSPENSION_GROUND_LABEL[suspension.ground]}
                  </span>
                  <span className={m.who} style={{ display: "block", overflowWrap: "anywhere" }}>
                    사유: {suspension.reason}
                  </span>
                </>
              ) : (
                "정상"
              )}
            </dd>
            {member.creator && (
              <>
                <dt>채널 인증</dt>
                <dd>
                  <VerificationTag facts={member.creator} />
                </dd>
                <dt>승인 서명 연결</dt>
                <dd>
                  <SignatureTag facts={member.creator} />
                </dd>
                <dt>팬꾹 링크</dt>
                <dd>
                  <LinkText facts={member.creator} />
                </dd>
                <dt>휴대폰</dt>
                <dd>
                  <PhoneCell loginId={member.loginId} name={name} masked={phoneMasked} canReveal={isOwner} />
                </dd>
              </>
            )}
          </dl>
        </section>

        <section aria-labelledby="h-member-records" className={a.card}>
          <div className={a.sectionH}>
            <h2 id="h-member-records">기록</h2>
          </div>
          <dl className={a.kv}>
            <dt>{member.role === "creator" ? "받은 선물" : "보낸 선물"}</dt>
            <dd>
              {member.orderCount}건{" "}
              <Link className={a.link} href={`/admin/orders${memberQuery}`}>
                주문 보기
              </Link>{" "}
              · <Link className={a.link} href={`/admin/payments${memberQuery}`}>
                결제·환불 보기
              </Link>
            </dd>
            <dt>1:1 문의</dt>
            <dd>
              {member.inquiryCount}건{" "}
              <Link className={a.link} href={`/admin/inquiries${memberQuery}`}>
                문의 보기
              </Link>
            </dd>
          </dl>
        </section>

        {(pending || isOwner) && (
          <section aria-labelledby="h-member-actions">
            <div className={a.sectionH}>
              <h2 id="h-member-actions" tabIndex={-1}>
                조치
              </h2>
            </div>
            <div className={a.stack} style={{ gap: 12 }}>
              {pending && (
                <div className={a.tblWrap}>
                  <table className={a.tbl} style={{ minWidth: 760 }}>
                    <caption className="sr-only">확인을 기다리는 채널 인증 요청</caption>
                    <thead>
                      <tr>
                        <th scope="col">채널</th>
                        <th scope="col">찾을 링크</th>
                        <th scope="col">요청 시각</th>
                        <th scope="col">
                          <span className="sr-only">처리</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <span className={a.tag}>{platformLabel(pending.platform)}</span>{" "}
                          <a className={a.link} href={pending.channelUrl} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: "anywhere" }}>
                            {pending.channelUrl}
                          </a>
                        </td>
                        <td className={a.mono}>{pending.linkHandle ? giftLinkText(pending.linkHandle) : "—"}</td>
                        <td className={`${a.mono} ${a.nowrap}`}>{pending.postedAt ? formatStamp(pending.postedAt) : "—"}</td>
                        <td className={a.act}>
                          <ApproveButton applicationId={pending.id} creatorName={name} returnFocusId="h-member-actions" onDone={setDone} />
                          <RejectButton applicationId={pending.id} creatorName={name} returnFocusId="h-member-actions" onDone={setDone} />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
              {isOwner && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <SuspensionDialog
                    memberId={member.id}
                    name={name}
                    mode={suspension ? "unsuspend" : "suspend"}
                    returnFocusId="h-member-actions"
                    onDone={setDone}
                  />
                  <WithdrawMemberButton loginId={member.loginId} name={name} />
                </div>
              )}
            </div>
          </section>
        )}

        <section aria-labelledby="h-member-log">
          <div className={a.sectionH}>
            <h2 id="h-member-log">조치 기록</h2>
            <span>누가 · 언제 · 무엇을 · 왜</span>
          </div>
          <div className={a.tblWrap}>
            <table className={a.tbl} style={{ minWidth: 640 }}>
              <caption className="sr-only">조치 기록 — 최근 것부터</caption>
              <thead>
                <tr>
                  <th scope="col">시각</th>
                  <th scope="col">누가</th>
                  <th scope="col">처리</th>
                  <th scope="col">사유</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className={a.empty}>
                      아직 처리 기록이 없어요.
                    </td>
                  </tr>
                ) : (
                  rows.map((r, i) => (
                    <tr key={`${r.at}-${i}`}>
                      <td className={`${a.mono} ${a.nowrap}`}>{formatDayTime(r.at)}</td>
                      <td>{r.actor}</td>
                      <td>{r.label}</td>
                      <td style={{ overflowWrap: "anywhere" }}>
                        {r.reason ?? (r.memo === "" ? <span className={a.faint}>—</span> : null)}
                        {r.memo !== "" && <span className={a.sub}>{r.reason ? " · " : ""}메모: {r.memo}</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
