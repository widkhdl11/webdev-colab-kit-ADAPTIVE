"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import type { MyAccount } from "@/entities/fan/model/my-account";
import { MustDeliverNotice } from "@/entities/notification/ui/must-deliver-notice";
import { FAN_PROFILE_EDIT } from "@/entities/session/model/home-path";
import { postAccount } from "@/features/account-edit/api/save-account-client";
import { WithdrawSelfPanel } from "@/features/account-withdraw-self/ui/withdraw-self-panel";
import { planAccountSettingsSave } from "@/features/account-edit/model/settings-input";
import { PasswordChangePanel } from "@/features/password-change/ui/password-change-panel";
import { PhoneChangePanel } from "@/features/phone-change/ui/phone-change-panel";
import { splitEmail, type EmailParts } from "@/features/signup/model/signup-fields";
import { useSaveBaseline } from "@/shared/lib/form-draft/use-save-baseline";
import { useSaveLine } from "@/shared/lib/form-draft/use-save-line";
import { SaveBar } from "@/shared/ui/save-bar";
import panel from "@/shared/ui/settings-panel.module.css";
import rows from "@/shared/ui/setting-rows.module.css";
import secs from "@/shared/ui/settings-sections.module.css";
import { AccountEmailField, emailFieldValue } from "./account-email-field";
import s from "./my-info.module.css";

// 팬 계정 설정(design-rules 27절 「계정 설정(팬)」, 2026-10-22 카드 d114 · 시안 docs/design/mockups/site/pilot-2026-10-22/me.html).
// 2026-12-06 재배치(사용자 지시 20항 — 크리에이터 계정 설정 승인 뒤 같은 배치로, UX 명세 docs/ux/pages/me.md):
//   회색 바탕 위 구역 셋 「로그인·보안」 · 「개인정보」 · 「알림」, 구역마다 흰 카드 한 장 — 한 줄 = 이름 · 지금 값 · 오른쪽 조작(공용 설정 줄 shared/ui/setting-rows).
//   카드 배치는 크리에이터 계정 설정과 같은 공용 배치(shared/ui/settings-sections). 이메일 입력 칸과 알림 스위치는 그대로 둔다.
//   저장 줄은 바꾼 것이 있을 때만 보인다(design-prompt 2-21의 4)·9-5의 4), 공용 SaveBar) — 전에는 늘 보였다.
//   회원 탈퇴는 맨 아래 구분선 밑 밑줄 글자 버튼 — 누르면 그 자리에 본인 탈퇴 칸이 열린다(전: 「회원 탈퇴」 줄 + 빨간 「탈퇴 안내」 버튼).
// 지금 있는 기능만 옮겨 담았다:
// - 비밀번호 변경(session-login INV-L12)·번호 변경(카카오 재인증, signup INV-U12)은 「변경」을 눌러야 그 줄 아래에 칸이 펼쳐진다. 두 칸은 저장과 따로 서버에 보낸다.
// - 이메일·알림 둘은 아래 「저장」으로 보낸다(/api/me). 이메일은 저장하면 바로 바뀌고 예전 주소로 변경 안내가 간다(my-account INV-A7, 2026-12-03).
//   닉네임은 프로필 수정 화면에서 고친다 — 여기서는 지금 값을 그대로 실어 보낸다(내 정보 저장이 닉네임 칸을 같이 받는다).
// - 회원 탈퇴를 펼치면 본인 탈퇴 칸(my-account INV-A17 — 지금 비밀번호 확인 뒤 바로 처리, features/account-withdraw-self).
// - 알림 스위치 설명은 시안의 스위치별 문구 그대로다. 시안에 없는 안내 문구는 두지 않는다(2026-10-16 사용자 — 문구 남발 금지).
//   「아이디는 바꿀 수 없어요 …」 문장은 머리 설명·「프로필 수정」 버튼과 겹쳐 뺐다(카드 d114).
// - 받을 주소 칸은 없다(2026-11-08 팬 주소 등록을 없앴다 — address-protection INV-P17). 주소는 선물마다 그때 입력한다.
// 저장 폼은 저장이 보내는 두 구역(개인정보 · 알림)과 저장 줄을 감싼다. 로그인·보안과 회원 탈퇴는 폼 밖이다 — 그 안의 칸은 각자 폼이라 겹치면 안 된다.

type Reveal = "phone" | "password" | "leave";

// 줄 전체가 누르는 칸 — 스위치 버튼 안에 이름·설명을 넣고, 이름은 지금처럼 aria-labelledby 로 붙인다
function Switch({ id, title, desc, on, onChange }: { id: string; title: string; desc: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={s.item}>
      <button className={s.swBtn} type="button" role="switch" aria-checked={on} aria-labelledby={`${id}-l`} onClick={() => onChange(!on)}>
        <span className={s.txt} id={`${id}-l`}>
          <span className={s.k}>{title}</span>
          <span className={s.sub}>{desc}</span>
        </span>
        <span className={s.trk} aria-hidden="true" />
      </button>
    </div>
  );
}

export function MyInfoPanel({ account }: { account: MyAccount }) {
  const id = useId();
  const f = (name: string) => `${id}-${name}`;
  const router = useRouter();
  const [open, setOpen] = useState<Reveal | null>(null);
  const [parts, setParts] = useState<EmailParts>(() => splitEmail(account.email ?? ""));
  const [kakao, setKakao] = useState(account.notifyKakao);
  const [mail, setMail] = useState(account.notifyEmail);
  const [instant, setInstant] = useState(account.notifyInstant);
  // 마지막으로 저장된 값 — 되돌리기가 돌아갈 곳. 저장에 성공하면 그 값으로 바뀐다
  const [saved, setSaved] = useState(() => ({ parts: splitEmail(account.email ?? ""), kakao: account.notifyKakao, mail: account.notifyEmail, instant: account.notifyInstant }));
  const snapshot = JSON.stringify([emailFieldValue(parts), kakao, mail, instant]);
  const line = useSaveLine(snapshot);
  const { dirty, markSaved } = useSaveBaseline(snapshot);
  const toggle = (which: Reveal) => {
    setOpen((cur) => (cur === which ? null : which));
  };
  const toLogin = () => router.push("/login?next=/me");

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (line.saving || !dirty) return;
    const form = new FormData(e.currentTarget);
    // 닉네임은 이 화면에서 고치지 않는다 — 지금 값을 그대로 싣는다(planAccountSettingsSave)
    const plan = planAccountSettingsSave({ nickname: account.nickname, email: String(form.get("email") ?? ""), notifyKakao: kakao, notifyEmail: mail, notifyInstant: instant });
    if (!plan.ok) return line.fail(plan.message);
    line.begin();
    const outcome = await postAccount(plan.input);
    if (outcome.kind === "login") {
      line.stop();
      return toLogin();
    }
    if (outcome.kind === "failed") return line.fail(outcome.message);
    markSaved(snapshot);
    setSaved({ parts, kakao, mail, instant });
    line.succeed(snapshot);
    router.refresh();
  };

  const revert = () => {
    line.clearError();
    setParts(saved.parts);
    setKakao(saved.kakao);
    setMail(saved.mail);
    setInstant(saved.instant);
  };

  return (
    <div className={s.wrap}>
      <header className="page-head">
        <div className="ph-row">
          <h1 className="ph-title" id={f("h")}>
            계정 설정
          </h1>
          <Link className="btn btn--line btn--sm" href={FAN_PROFILE_EDIT}>
            프로필 수정
          </Link>
        </div>
        <p className="ph-desc">보안·알림을 관리합니다. 닉네임은 ‘프로필 수정’에서 변경해 주세요.</p>
      </header>

      <div className={secs.page}>
        <section className={`${secs.sec} ${secs.secRows}`} aria-labelledby={f("sec1")} data-me-group="security">
          <h2 className={secs.secT} id={f("sec1")}>
            로그인·보안
          </h2>
          <div className={`${panel.card} ${secs.rowsCard}`}>
            <div className={rows.list}>
              <div className={rows.item}>
                <div className={rows.row}>
                  <span className={rows.name}>비밀번호</span>
                  <span className={rows.val}>
                    <span aria-hidden="true">••••••••</span>
                    <span className="sr-only">설정됨</span>
                  </span>
                  <div className={rows.act}>
                    <button
                      className="btn btn--line btn--sm"
                      type="button"
                      aria-expanded={open === "password"}
                      aria-controls={open === "password" ? f("pw-panel") : undefined}
                      aria-label="비밀번호 변경"
                      onClick={() => toggle("password")}
                    >
                      변경
                    </button>
                  </div>
                </div>
                {open === "password" && (
                  <div className={rows.panel}>
                    <PasswordChangePanel id={f("pw-panel")} onLoginExpired={toLogin} flat />
                  </div>
                )}
              </div>
              <div className={rows.item}>
                <div className={rows.row}>
                  <span className={rows.name}>휴대폰 번호</span>
                  <span className={account.phoneMasked ? rows.val : `${rows.val} ${rows.empty}`}>{account.phoneMasked ?? "등록된 번호 없음"}</span>
                  <div className={rows.act}>
                    <button
                      className="btn btn--line btn--sm"
                      type="button"
                      aria-expanded={open === "phone"}
                      aria-controls={open === "phone" ? f("tel-panel") : undefined}
                      aria-label="휴대폰 번호 변경"
                      onClick={() => toggle("phone")}
                    >
                      변경
                    </button>
                  </div>
                </div>
                {open === "phone" && (
                  <div className={rows.panel}>
                    <PhoneChangePanel id={f("tel-panel")} onLoginExpired={toLogin} onChanged={() => router.refresh()} flat />
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 저장 폼 — 저장이 보내는 이메일·알림 두 구역과 저장 줄. 저장 줄은 바꾼 것이 있을 때만 보이고 화면 아래에 붙는다(2-21의 4)).
            저장 결과 한 줄(role=status)은 늘 두고 글자만 바꾼다 — 칸이 새로 생기면 화면 읽기 프로그램이 읽지 않는 경우가 있다. */}
        <form className={secs.nest} id={f("form")} onSubmit={onSubmit} aria-labelledby={f("h")} data-me-save="">
          <section className={`${secs.sec} ${secs.secRows}`} aria-labelledby={f("sec2")} data-me-group="personal">
            <h2 className={secs.secT} id={f("sec2")}>
              개인정보
            </h2>
            <div className={`${panel.card} ${secs.rowsCard}`}>
              <div className={rows.list}>
                <div className={rows.item}>
                  <dl className={rows.row}>
                    <dt className={rows.name}>아이디</dt>
                    <dd className={rows.val}>{account.loginId}</dd>
                  </dl>
                </div>
                <div className={rows.item}>
                  <div className={`${rows.row} ${s.mailRow}`}>
                    <label className={rows.name} htmlFor={f("mail")}>
                      이메일
                    </label>
                    <div className={s.mailVal}>
                      <AccountEmailField id={f("mail")} parts={parts} onParts={setParts} describedBy={f("mail-h")} />
                      <p className={s.sub} id={f("mail-h")}>
                        {/* my-account INV-A7(2026-12-03): 확인 절차 없이 저장하면 바로 바뀐다. 바꾸면 예전 주소로 변경 안내가 한 통 간다 */}
                        이메일 알림은 이 주소로 보내 드립니다. 바꾸면 이전 주소로 변경 안내를 보내 드립니다.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className={secs.sec} aria-labelledby={f("sec3")} data-me-group="notify">
            <h2 className={secs.secT} id={f("sec3")}>
              알림
            </h2>
            <div className={`${panel.card} ${secs.rowsCard}`}>
              <Switch id={f("n1")} title="카카오톡 알림" desc="승인·배송 등 선물 관련 알림톡 수신" on={kakao} onChange={setKakao} />
              <Switch id={f("n2")} title="이메일 알림" desc="선물 소식을 이메일로 함께 수신" on={mail} onChange={setMail} />
              {/* 상태 알림 다섯은 기본이 하루 한 번 묶음(notification-batching INV-NB5, UX 명세 notify-settings) */}
              <Switch id={f("n3")} title="선물 소식 바로 받기" desc="끄면 하루 한 번 오후 7시에 모아서 보냅니다" on={instant} onChange={setInstant} />
            </div>
            {/* 꼭 가는 알림은 두 칸을 꺼도 간다(notifications INV-N6 표, 2026-10-12 문제집 D7) — 접지 않고 스위치 카드 바로 아래 작은 글로 늘 보인다(my-account INV-A11) */}
            <MustDeliverNotice audience="fan" id={f("noti-must")} className={secs.note} titleClassName={s.mustT} bodyClassName={s.mustL} />
          </section>

          <SaveBar id={f("save")} show={dirty} saving={line.saving} error={line.error} saved={line.saved} onRevert={revert} />
        </form>

        <div className={secs.leave} data-me-group="leave">
          <button className="btn btn--text btn--sm" type="button" aria-expanded={open === "leave"} aria-controls={open === "leave" ? f("leave-panel") : undefined} onClick={() => toggle("leave")}>
            회원 탈퇴
          </button>
          {/* 닫으면 칸을 지운다 — 입력한 비밀번호가 화면에 남지 않는다 */}
          {open === "leave" ? (
            <div className={secs.leaveBody} id={f("leave-panel")}>
              <WithdrawSelfPanel role="fan" onLoginExpired={toLogin} flat />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
