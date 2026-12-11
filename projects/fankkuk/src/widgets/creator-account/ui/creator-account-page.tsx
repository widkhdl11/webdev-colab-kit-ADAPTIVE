"use client";

import { currentHashId } from "@/shared/lib/navigation/hash-id";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId } from "react";
import type { MyVerification, MyVerificationState } from "@/entities/creator/model/creator-verification";
import type { NotificationSettings } from "@/entities/notification/model/notification-settings";
import {
  CREATOR_ACCOUNT,
  CREATOR_SETTINGS,
  movedCreatorSectionHref,
} from "@/entities/session/model/home-path";
import { VerificationPanel, VerificationStageTag } from "@/features/creator-verify/ui/verification-panel";
import { NotifySettingsPanel } from "@/features/notify-settings/ui/notify-settings-panel";
import { WithdrawSelfPanel } from "@/features/account-withdraw-self/ui/withdraw-self-panel";
import { PasswordChangePanel } from "@/features/password-change/ui/password-change-panel";
import { PhoneChangePanel } from "@/features/phone-change/ui/phone-change-panel";
import { CREATOR_CHANNEL_CREATE_PATH } from "@/shared/config/creator-paths";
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

/** 본인 채널 인증 — 「내 팬꾹 설정 > 채널 인증」 탭 맨 위 카드 하나.
 *  2026-12-07 배치 재작업(UX 명세 creator-profile 「2026-12-07 바뀌는 것」, 카드 fankkuk-20261207-2-d1·d2):
 *  모든 상태에서 같은 카드 — 제목 h2 「본인 채널 인증」 + 지금 상태 뱃지, 안쪽은 VerificationPanel(번호 1·2 · 값 줄 · 끝 줄).
 *  인증 완료도 접지 않는다(design-prompt 9-8 지금 값은 접지 않는다 — 옛 「✓ 본인 채널 인증 완료 · 보기」 한 줄은 없앴다).
 *  채널이 없으면(signup INV-U21) 「내 팬꾹 만들기」 한 줄. #verify 주소(알림톡 · 지금 할 일 · 공지 이미지 안내)는 이 카드를 가리킨다. */
export function CreatorChannelOwnerRow({ verification }: { verification: CreatorVerificationProps }) {
  const id = useId();
  const { state, rows } = verification;
  return (
    <section className={`${s.wrap} ${panel.card} ${s.verifyBox}`} id="verify" aria-labelledby={`${id}-h`} data-ca-group="channel">
      <div className={panel.cardHead}>
        <h2 className={panel.cardTitle} id={`${id}-h`}>
          본인 채널 인증
        </h2>
        {state.name === null ? null : <VerificationStageTag state={state} rows={rows} />}
      </div>
      {state.name === null ? (
        // signup INV-U21: 채널이 없으면 1·2(팬꾹 링크·채널 주소)를 보이지 않고 채널 만들기로 보낸다(UX 명세 「가입 밖에서 바뀌는 것」)
        <div className={s.row}>
          <span className={s.v}>내 팬꾹 만들기 전</span>
          <Link className="btn btn--line btn--sm" href={CREATOR_CHANNEL_CREATE_PATH}>
            내 팬꾹 만들기
          </Link>
        </div>
      ) : (
        <VerificationPanel state={state} rows={rows} loginId={verification.loginId ?? null} />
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

/** 알림 설정(/creator/account) — 「알림 수신 방법」 카드 하나(2026-12-11 req-fankkuk-20261211-1 I4, UX 명세 notify-settings · 시안 C3).
 *  전: 스위치 셋(카카오톡 알림 · 이메일 알림 · 선물 소식 바로 받기, 누르는 즉시 저장) + 끌 수 없는 알림 안내. 이제 바꾼 뒤 「저장」으로 보낸다. */
export function CreatorAccountPage({ notify }: { notify: NotificationSettings }) {
  const router = useRouter();
  const toLogin = () => router.push(`/login?next=${CREATOR_ACCOUNT}`);
  // 옛 링크 /creator/account#verify — 본인 채널 인증은 2026-11-13 프로필 수정 채널 탭으로 옮겼다
  useEffect(() => {
    const moved = movedCreatorSectionHref(CREATOR_ACCOUNT, currentHashId());
    if (moved) window.location.replace(moved);
  }, []);

  return (
    <div className={`${s.wrap} ${s.notifyPage}`} data-ca-group="notify">
      <header className="page-head">
        <div className="ph-row">
          <h1 className="ph-title">알림 설정</h1>
        </div>
        <p className="ph-desc">알림을 관리합니다.</p>
      </header>
      <NotifySettingsPanel settings={notify} audience="creator" onLoginExpired={toLogin} />
    </div>
  );
}
