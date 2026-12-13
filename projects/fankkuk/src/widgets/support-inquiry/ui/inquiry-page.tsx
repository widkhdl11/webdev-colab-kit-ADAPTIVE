"use client";

import { INQUIRY_KIND_LABELS } from "@/entities/inquiry/model/inquiry-kind";
import type { MyInquiry } from "@/entities/inquiry/model/my-inquiry";
import { InquiryForm } from "@/features/inquiry-submit/ui/inquiry-form";
import { formatDateTime } from "@/shared/lib/format/datetime";
import { statusTagClass } from "@/shared/ui/status-tone";
import s from "./inquiry-page.module.css";

// 1:1 문의 전용 화면 /support/inquiry (UX 명세 docs/ux/pages/support-inquiry.md, req-fankkuk-20261213-1).
// 2026-12-13 고객센터 안에 있던 양식·「내 문의」를 그대로 옮겼다 — 칸·검사·접수·목록 모양은 바꾸지 않는다(기준 2).
// 머리(제목·안내 한 줄) → 680 한 기둥: 양식(로그인 전엔 로그인 버튼, 문의 제한이면 안내) → 「내 문의」(로그인했을 때만, 쓴 사람 본인 것만 — DB 가 거른다).
// 옛 위치 id(inquiry-title·mine-title)를 이 화면에 그대로 둔다 — 고객센터가 옛 주소를 여기로 보낸다.

function Chevron() {
  return (
    <svg data-icon="line" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m4 7.5 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MyInquiries({ inquiries }: { inquiries: readonly MyInquiry[] }) {
  return (
    <section className={s.mine} aria-labelledby="mine-title">
      <h2 id="mine-title">내 문의</h2>
      {inquiries.length === 0 ? (
        <p className="t-meta center">등록한 문의가 없습니다.</p>
      ) : (
        <div className="acc">
          {inquiries.map((q) => (
            <details key={q.id} name="my-inquiry">
              <summary>
                <span className="q">
                  <b>{q.title}</b>
                </span>
                {q.status === "answered" ? <span className={statusTagClass("success")}>답변 완료</span> : <span className={statusTagClass("warn")}>답변 대기</span>}
                <Chevron />
              </summary>
              <div className="ans">
                <p className="t-meta">
                  {INQUIRY_KIND_LABELS[q.kind]}
                  {q.orderNo && ` · 주문번호 ${q.orderNo}`} · {formatDateTime(q.createdAt)}
                </p>
                <p className={s["mine-text"]}>{q.body}</p>
                {q.status === "answered" && q.answer !== null ? (
                  <div className={s["mine-reply"]}>
                    <p className="t-strong">팬꾹의 답변{q.answeredAt && ` · ${formatDateTime(q.answeredAt)}`}</p>
                    <p className={s["mine-text"]}>{q.answer}</p>
                  </div>
                ) : (
                  <p className="t-meta">답변 대기 중입니다. 접수 순서대로 답변합니다.</p>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

export function InquiryPage({
  signedIn,
  myInquiries,
  inquiryRestricted,
}: {
  signedIn: boolean;
  myInquiries: readonly MyInquiry[];
  inquiryRestricted: boolean;
}) {
  return (
    <main id="main" className={s.page}>
      <div className="pub-inner">
        <div className={s.col}>
          <header className="page-head" id="inquiry-title">
            <div className="ph-row">
              <h1 className="ph-title">1:1 문의</h1>
            </div>
            {/* 「내 문의」는 로그인해야 보이므로 로그인 전에는 뒷문장을 뺀다(고객센터에 있던 문장 그대로) */}
            <p className="ph-desc">문의는 접수 순서대로 답변합니다.{signedIn && " 답변은 ‘내 문의’에서 확인해 주세요."}</p>
          </header>
          <InquiryForm signedIn={signedIn} restricted={inquiryRestricted} />
          {signedIn && <MyInquiries inquiries={myInquiries} />}
        </div>
      </div>
    </main>
  );
}
