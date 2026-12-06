"use client";

import { currentHashId } from "@/shared/lib/navigation/hash-id";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { myVerificationPanel, type MyVerification, type MyVerificationState } from "@/entities/creator/model/creator-verification";
import { MustDeliverNotice } from "@/entities/notification/ui/must-deliver-notice";
import { APPROVAL_DEADLINE_DAYS } from "@/entities/order/config/approval-deadline";
import {
  CREATOR_ACCOUNT,
  CREATOR_SETTINGS,
  movedCreatorSectionHref,
} from "@/entities/session/model/home-path";
import { sendCreatorNotify } from "@/features/creator-settings-save/api/send-creator-settings";
import { VerificationPanel, VerificationStageTag } from "@/features/creator-verify/ui/verification-panel";
import { WithdrawSelfPanel } from "@/features/account-withdraw-self/ui/withdraw-self-panel";
import { PasswordChangePanel } from "@/features/password-change/ui/password-change-panel";
import { PhoneChangePanel } from "@/features/phone-change/ui/phone-change-panel";
import { CREATOR_CHANNEL_CREATE_PATH } from "@/shared/config/creator-paths";
import { useHashOpen } from "@/shared/lib/navigation/use-hash-open";
import { useSingleOpen } from "@/shared/lib/single-open/single-open";
import panel from "@/shared/ui/settings-panel.module.css";
import rows from "@/shared/ui/setting-rows.module.css";
import s from "./creator-account.module.css";

// 2026-11-13 재분류(UX 명세 creator-profile, DECISIONS 같은 날): 이 화면은 「알림 설정」으로 이름을 바꿔 알림만 남는다(주소 /creator/account 그대로).
// 보안(비밀번호·휴대폰 번호)·회원 탈퇴는 계정 설정(옛 상세 설정, /creator/settings)으로(2026-12-06부터 「로그인·보안」 카드의 줄 두 개 · 맨 아래 「회원 탈퇴」 글자 버튼), 본인 채널 인증은 프로필 수정 「채널」 탭으로 옮겼다
// (같은 날 사용자 지시로 프로필 수정 「계정」 탭을 없앰). 아래 구역 부품을 내보내 앱 레이어가 그 화면에 끼운다. 구역 안의 동작·문구는 그대로다.
// 본인 채널 인증의 겉모양은 공용 settings-panel 판, 보안 줄은 공용 설정 줄(shared/ui/setting-rows), 회원 탈퇴 자리는 계정 설정 화면이 그린다.
// (아래는 옮기기 전 설명)
// 크리에이터 계정 설정(design-rules 27절 「4파트 나머지 다섯 화면」, 2026-10-22 카드 d115 · 시안 docs/design/mockups/site/pilot-2026-10-22/creator-account.html).
// 2026-10-16 사용자 「만들어봐」 — 상세 설정 아래 접힌 「계정」 칸(본인 확인·알림·계정 보안)을 이 화면으로 옮겼다.
// 배치는 계정 설정(팬)과 같다: 카드 없이 880 기둥 안 12열 4 + 8 묶음 둘 — 보안(비밀번호·휴대폰 번호·본인 채널 인증) → 알림
// → 「상세 설정」 안내 줄 → 구분선 → 회원 탈퇴(맨 끝). 탈퇴 하나뿐이던 「개인정보」 카드는 없어졌다. 지금 있는 기능만 옮겨 담았다:
// - 비밀번호 변경(session-login INV-L12)·번호 바꾸기(카카오 재인증, signup INV-U12)·본인 채널 인증(creator-verification)은 버튼을 눌러야 그 줄 아래에 칸이 펼쳐진다.
// - 시안의 이메일·이름 바꾸기, 알림 종류별 스위치 넷은 크리에이터에게 지금 없는 기능이라 두지 않는다 — 알림은 카카오·이메일 두 칸(my-account INV-A11),
//   승인 요청처럼 꼭 가는 알림은 끄는 스위치 없이 「끌 수 없는 알림」으로 알린다(notifications INV-N6). 스위치는 누르는 즉시 저장하고, 실패하면 되돌린다.
// - 회원 탈퇴는 팬 화면과 같이 펼치면 본인 탈퇴 칸(my-account INV-A17, features/account-withdraw-self).

type Msg = { ok: boolean; text: string } | null;

// 줄 전체가 누르는 칸(높이 64) — 이름·설명·막대가 한 스위치 버튼 안에 있다(계정 설정(팬) my-info-page 의 Switch 와 같은 모양)
function Switch({
  id,
  title,
  desc,
  on,
  busy,
  describedBy,
  onChange,
}: {
  id: string;
  title: string;
  desc: string;
  on: boolean;
  busy: boolean;
  describedBy?: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className={`${s.item} ${s.swItem}`}>
      <button
        className={s.swBtn}
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-l`}
        aria-describedby={describedBy}
        aria-disabled={busy}
        // 저장 중 다시 누르기는 저장 함수 맨 앞에서 한 번만 막는다 — 여기서도 막으면 두 장치가 겹쳐 어느 쪽도 시험이 붙들지 못했다
        onClick={() => onChange(!on)}
      >
        <span className={s.txt} id={`${id}-l`}>
          <span className={s.k}>{title}</span>
          <span className={s.sub}>{desc}</span>
        </span>
        <span className={s.trk} aria-hidden="true" />
      </button>
    </div>
  );
}

/** 보안 줄 둘 — 비밀번호 · 휴대폰 번호. 계정 설정(/creator/settings)의 「로그인·보안」 카드 안.
 *  2026-12-06 계정 설정 재배치(사용자 지시): 한 줄 = 이름 · 지금 값 · 오른쪽 「변경」(shared/ui/setting-rows, H3). 비밀번호 값은 가림 점, 휴대폰 번호는 지금처럼 가린 번호(010-****-1234).
 *  「변경」을 누르면 그 줄 아래에 칸이 열리고, 다시 누르면 닫힌다. 카드·구역 제목은 계정 설정 화면이 그린다. 로그인이 끊기면 계정 설정의 이 카드(#security)로 돌아온다.
 *  열림 상태는 계정 설정이 넘긴 것(SingleOpenProvider)을 쓴다 — 받기 설정·회원 탈퇴와 합쳐 한 번에 하나만 열린다(2026-12-06 리뷰) */
export function CreatorSecurityRows({ phoneMasked }: { phoneMasked: string | null }) {
  const id = useId();
  const f = (name: string) => `${id}-${name}`;
  const router = useRouter();
  const toLogin = () => router.push(`/login?next=${encodeURIComponent(`${CREATOR_SETTINGS}#security`)}`);
  const { open, toggle } = useSingleOpen();
  return (
    <div className={rows.list} data-ca-group="security">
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
          <span className={phoneMasked ? rows.val : `${rows.val} ${rows.empty}`}>{phoneMasked ?? "등록된 번호가 없어요"}</span>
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
  );
}

export type CreatorVerificationProps = {
  state: MyVerificationState;
  rows: readonly MyVerification[];
  apiPlatforms: readonly string[];
  /** 로그인 아이디 — 팬꾹 링크 미리 확인용(signup INV-U14) */
  loginId?: string | null;
};

/** 본인 채널 인증 — 프로필 수정 「채널」 탭 맨 위.
 *  2026-12-06 v4(UX 명세 creator-profile 「v4」, design-rules 58절, 시안 profile-edit-v4-20261206):
 *  - 인증 완료(verified)면 초록 한 줄 「✓ 본인 채널 인증 완료 · 보기」 — 「보기」를 누르면 지금 안내(VerificationPanel)가 그 아래 열린다. 주소가 #verify 면 펼친 채 연다(옛 안내 링크)
 *  - 아니면(인증 전 · 링크 없음 · 확인 중 · 반려 · 신청 마감 · 재확인 유예) 지금 안내 판이 그 자리에 펼친 채로 — 할 일이 남은 상태라 접지 않는다
 *  - 채널이 없으면(signup INV-U21) 「내 팬꾹 만들기」 한 줄
 *  안내 판 안쪽은 고치지 않고 제목 · 뱃지 줄만 뺀다(nameless) — 지금 상태 뱃지(인증 전 · 확인 중 · 반려 · 링크 확인 필요 …)는 판 제목 옆에 한 번.
 *  판 이름은 늘 h2 「본인 채널 인증」 — 완료 한 줄에서는 화면 낭독기용으로만 둔다(채널 탭의 다른 카드와 같은 제목 단계). */
export function CreatorChannelOwnerRow({ verification }: { verification: CreatorVerificationProps }) {
  const id = useId();
  const [open, setOpen] = useHashOpen(["verify"]);
  const { state, rows } = verification;
  const stage = myVerificationPanel(state, rows).stage;
  const board = <VerificationPanel variant="account" state={state} rows={rows} loginId={verification.loginId ?? null} nameless />;
  if (state.name !== null && stage === "verified") {
    const bodyId = `${id}-body`;
    return (
      <section className={s.wrap} id="verify" aria-labelledby={`${id}-h`} data-ca-group="channel" data-verify="done">
        <div className="sr-only">
          <h2 id={`${id}-h`}>본인 채널 인증</h2>
        </div>
        <p className={s.doneLine}>
          <span aria-hidden="true">✓</span>
          <b>본인 채널 인증 완료</b>
          <button className="btn btn--text btn--sm" type="button" aria-expanded={open} aria-controls={open ? bodyId : undefined} onClick={() => setOpen(!open)}>
            {open ? "닫기" : "보기"}
          </button>
        </p>
        {open ? (
          <div className={`${panel.card} ${s.doneBody}`} id={bodyId}>
            {board}
          </div>
        ) : null}
      </section>
    );
  }
  return (
    <section className={`${s.wrap} ${panel.card} ${s.verifyBox}`} id="verify" aria-labelledby={`${id}-h`} data-ca-group="channel" data-verify="board">
      <div className={panel.cardHead}>
        <h2 className={panel.cardTitle} id={`${id}-h`}>
          본인 채널 인증
        </h2>
        {state.name === null ? null : <VerificationStageTag state={state} rows={rows} />}
      </div>
      {state.name === null ? (
        // signup INV-U21: 채널이 없으면 ①②(팬꾹 링크·채널 주소)를 보이지 않고 채널 만들기로 보낸다(UX 명세 「가입 밖에서 바뀌는 것」)
        <div className={s.row}>
          <span className={s.v}>내 팬꾹 만들기 전</span>
          <Link className="btn btn--line btn--sm" href={CREATOR_CHANNEL_CREATE_PATH}>
            내 팬꾹 만들기
          </Link>
        </div>
      ) : (
        board
      )}
    </section>
  );
}

/** 회원 탈퇴 — 본인 탈퇴 칸(my-account INV-A17). 계정 설정 맨 아래 「회원 탈퇴」 글자 버튼을 누르면 그 자리에 열린다(2026-12-06 재배치).
 *  회색 바탕 위 구분선 밑에 상자 없이 연다(flat) — 바탕 위 면·테두리·그림자를 겹친 상자는 design-prompt 16-2 에 어긋난다.
 *  진행 중인 주문이 남았거나 카카오 서명 기록이 있으면 서버가 막고 1:1 문의 링크를 준다 */
export function CreatorLeaveBody() {
  const router = useRouter();
  const toLogin = () => router.push(`/login?next=${encodeURIComponent(`${CREATOR_SETTINGS}#leave`)}`);
  return (
    <div className={s.wrap} data-ca-group="leave">
      <WithdrawSelfPanel role="creator" onLoginExpired={toLogin} flat />
    </div>
  );
}

/** 알림 설정(/creator/account) — 알림 묶음 하나(2026-11-13 리뷰: 상세 설정 안내 줄은 명세에 없어 뺐다) */
export function CreatorAccountPage({
  notify,
}: {
  notify: { kakao: boolean; email: boolean; instant: boolean };
}) {
  const id = useId();
  const f = (name: string) => `${id}-${name}`;
  const router = useRouter();
  const toLogin = () => router.push(`/login?next=${CREATOR_ACCOUNT}`);
  // 옛 링크 /creator/account#verify — 본인 채널 인증은 2026-11-13 프로필 수정 채널 탭으로 옮겼다
  useEffect(() => {
    const moved = movedCreatorSectionHref(CREATOR_ACCOUNT, currentHashId());
    if (moved) window.location.replace(moved);
  }, []);
  const [alarm, setAlarm] = useState(notify);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  // 스위치는 누르는 즉시 저장한다. 실패하면 화면 값을 저장된 값으로 되돌린다.
  const toggleNotify = async (key: "kakao" | "email" | "instant", value: boolean) => {
    if (saving) return;
    const before = alarm;
    const next = { ...alarm, [key]: value };
    setAlarm(next);
    setSaving(true);
    setMsg(null);
    const r = await sendCreatorNotify(next);
    setSaving(false);
    if (r.kind === "login") {
      toLogin();
      return;
    }
    if (r.kind === "ok") {
      setMsg({ ok: true, text: "알림 설정이 저장되었습니다." });
      return;
    }
    setAlarm(before);
    setMsg({ ok: false, text: r.message });
  };

  return (
    // 2026-11-14 재디자인(시안 settings-account-20261113 #notify · #notify-fail): 폭 --col-form 720, 스위치 셋은 흰 카드 한 장 안 줄 80(줄 전체가 누르는 칸),
    // 저장 결과는 그 카드 안 아래 한 줄, 끌 수 없는 알림은 카드 밖 하늘 상자 + ⓘ 아이콘. 동작·문구는 그대로
    <div className={`${s.wrap} ${s.notifyPage}`}>
      <header className="page-head">
        <div className="ph-row">
          <h1 className="ph-title">알림 설정</h1>
        </div>
        <p className="ph-desc">알림을 관리합니다.</p>
      </header>

      <section className={s.notifyStack} aria-labelledby={f("sec2")} data-ca-group="notify">
        <h2 className={s.secH} id={f("sec2")}>
          알림
        </h2>
        <div className={s.swCard}>
          {/* 스위치 이름은 팬 계정 설정과 같다(design-rules 12절 「계정 설정」) */}
          <Switch
            id={f("n1")}
            title="카카오톡 알림"
            desc="필수 알림 외 소식을 알림톡으로 수신"
            on={alarm.kakao}
            busy={saving}
            describedBy={f("must")}
            onChange={(v) => void toggleNotify("kakao", v)}
          />
          <Switch
            id={f("n2")}
            title="이메일 알림"
            desc="카카오톡 알림과 같은 소식을 이메일로 수신"
            on={alarm.email}
            busy={saving}
            describedBy={f("must")}
            onChange={(v) => void toggleNotify("email", v)}
          />
          {/* 상태 알림 다섯은 기본이 하루 한 번 묶음(notification-batching INV-NB5, UX 명세 notify-settings) — 필수 알림과 상관없어 안내를 잇지 않는다 */}
          <Switch
            id={f("n3")}
            title="선물 소식 바로 받기"
            desc="끄면 하루 한 번 오후 7시에 모아서 보냅니다"
            on={alarm.instant}
            busy={saving}
            onChange={(v) => void toggleNotify("instant", v)}
          />
          {/* 저장 결과 — 바뀐 스위치 가까이, 스위치 카드 안 아래 한 줄. 실패는 alert, 성공은 status 두 줄(팬 계정 설정과 같다).
              늘 두고 글자만 바꾼다(빈 칸은 공통 .err:empty·.okmsg:empty, 둘 다 비면 줄 자체가 자리를 비운다) */}
          <div className={s.msgs} data-ca-msg="">
            <p className={`err ${s.msg}`} role="alert">
              {msg && !msg.ok ? msg.text : ""}
            </p>
            <p className={`okmsg ${s.msg}`} role="status">
              {msg?.ok ? msg.text : ""}
            </p>
          </div>
        </div>
        {/* 꼭 가는 알림(승인 요청·돌려보내는 선물 등)은 두 칸을 꺼도 간다(notifications INV-N6 표, 2026-10-12 문제집 D7) — 접지 않고 늘 보인다(my-account INV-A11) */}
        <div className={s.must}>
          <span className={s.mustIco} aria-hidden="true">
            <svg data-icon="line" viewBox="0 0 24 24" focusable="false">
              <circle data-duo="" cx="12" cy="12" r="10" />
              <path d="M12 16v-4" />
              <path d="M12 8h.01" />
            </svg>
          </span>
          <MustDeliverNotice
            audience="creator"
            id={f("must")}
            className={s.mustP}
            titleClassName={s.mustT}
            bodyClassName={s.mustL}
            extra={`승인 요청은 ${APPROVAL_DEADLINE_DAYS}일 동안 응답하지 않으면 자동 반려됩니다.`}
          />
        </div>
      </section>
    </div>
  );
}
