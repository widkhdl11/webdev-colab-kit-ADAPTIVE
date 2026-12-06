"use client";

import { currentHashId } from "@/shared/lib/navigation/hash-id";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { BlockedFan } from "@/entities/creator/api/blocked-senders";
import { formatDate } from "@/shared/lib/format/datetime";
import { statusTagClass } from "@/shared/ui/status-tone";
import type { MySignatureLink } from "@/entities/creator/api/signature-link-reads";
import type { ChannelTodo } from "@/features/creator-action-items/model/channel-todo";
import { CREATOR_CHANNEL_CREATE_PATH, CREATOR_CHANNEL_VERIFY_PATH } from "@/shared/config/creator-paths";
import { CREATOR_SETTINGS, CREATOR_SIGNATURE_LINK, movedCreatorSectionHref } from "@/entities/session/model/home-path";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import { FaceAvatar } from "@/shared/ui/face-avatar";
import { SingleOpenProvider, type SingleOpen } from "@/shared/lib/single-open/single-open";
import type { MyAddressStatus } from "@/entities/address/api/my-address-status";
import { addressOnFileText } from "@/entities/address/ui/address-on-file-text";
import { ADDRESS_KEY_MISSING_TEXT } from "@/features/creator-address/ui/address-copy";
import { AddressChangeForm } from "@/features/creator-address/ui/address-change-form";
import { sendUnblock } from "@/features/creator-unblock/api/send-unblock";
import { isResting, type CalendarDate, type MyCreatorReceiving } from "@/entities/creator/model/receiving";
import { ReceivingSection } from "./receiving-section";
import { HardItemsSection } from "./hard-items-section";
import type { MyHardItems } from "@/entities/gift-item/model/hard-items";
import { SettingsIconSvg, type SettingsIcon } from "./settings-icons";
import panel from "@/shared/ui/settings-panel.module.css";
import rows from "@/shared/ui/setting-rows.module.css";
import secs from "@/shared/ui/settings-sections.module.css";
import l from "./account-layout.module.css";
import s from "./creator-settings.module.css";

// 계정 설정 /creator/settings — 크리에이터의 선물 받기 준비·선물 받기 설정·로그인 보안·회원 탈퇴.
// 2026-12-06 사용자 지시로 배치를 다시 짰다(UX 명세 docs/ux/pages/creator-settings.md, design-prompt 9-10 · ui-ux-screen-rules H절):
//  - 접이식 묶음(주소 설정·받기 설정·차단한 팬 / 보안·회원 탈퇴)과 머리 아래 항목 이름 부제를 없앴다.
//  - 구역 1 「선물을 받으려면 먼저 해 주세요」: 아직 하지 않은 일만 타일로(채널 인증 · 카카오톡 인증 알림 연결 · 주소 등록). 다 하면 구역째 사라진다.
//    채널 타일은 처리할 일 줄과 같은 판정(signup INV-U21·U23 — 채널이 없으면 「내 팬꾹 만들기」, 확인 대기면 버튼 없이 「확인 중」).
//    선물이 들어오는 조건은 채널 인증(creator-verification INV-V22), 승인 서명의 조건은 카카오톡 연결·주소(approval-signature · address-protection INV-S13).
//  - 구역 2 「선물 받기」 · 구역 3 「로그인·보안」: 카드 한 장에 줄(이름 · 지금 값 · 오른쪽 조작, H3). 아무것도 열지 않아도 지금 값이 보인다(9-5 1)).
//    받기 설정·차단한 팬(1명 이상)만 그 줄 아래에 열린다 — 한 번에 하나(2026-12-06 사용자 「한 항목씩만」을 그대로 잇는다). 차단 0명은 「없음」만, 누를 것 없음.
//  - 회원 탈퇴: 카드 밖 맨 아래 구분선 밑 밑줄 글자 버튼. 누르면 그 자리에 탈퇴 칸이 열리고, 닫으면 칸을 지워 입력한 비밀번호가 남지 않는다.
//  - 채워진 버튼은 구역 1 타일에만, 줄의 조작은 선 버튼(사용자 지시).
// 보안 줄과 탈퇴 칸 안쪽은 앱 레이어가 넘긴다(widgets/creator-account 의 부품 — 위젯끼리 import 하지 않는다).
// 옛 주소(#address · #receiving · #blocked · #security · #leave)로 오면 그 줄로 가고, 열리는 줄이면 연다. 다른 화면으로 옮겨진 칸(#fandom · #link · #days)은 지금 자리로 보낸다.
//
// 주소 등록·변경(address-protection INV-P13): 확인 창에서 주소를 입력하고 「카카오톡으로 서명하기」를 누르면 이 브라우저에서 봉인해 보낸다.
// 카카오 재서명 자리는 지금 로컬 가짜 서명 창구가 맡고(카드 d28), 운영에서는 서버가 창구가 없어 거부한다.
// 「등록됨」은 서버에 저장된 뒤에만 바뀐다. 처음 그리는 값은 DB 읽기 함수(my_creator_address_status)의 등록 여부다.
// 차단 풀기는 로그인 세션으로 저장한다(decline-block INV-D10, 카드 d26) — 풀어도 주소는 열리지 않고, 새 선물은 건마다 서명 승인이 있어야 나간다.
// 주소는 값을 받지 않는다 — 이름표와 등록한 날만 보여 준다(INV-P16).

type SheetState = { kind: "address" } | { kind: "unblock"; fan: BlockedFan } | null;

/** 줄 아래에 열리는 칸 — 한 번에 하나. 비밀번호·휴대폰 번호는 「로그인·보안」 줄(앱 레이어가 넘긴 보안 줄이 SingleOpenProvider 로 같은 상태를 쓴다 —
 *  2026-12-06 리뷰: 따로 열려 탈퇴 칸과 함께 「현재 비밀번호」 칸이 둘 보였다) */
const OPEN_KEYS = ["receiving", "blocked", "leave", "password", "phone"] as const;
type Open = (typeof OPEN_KEYS)[number];
const isOpenKey = (key: string): key is Open => (OPEN_KEYS as readonly string[]).includes(key);
/** 주소 끝 #이름으로 열 수 있는 칸 */
const OPENABLE: readonly string[] = ["receiving", "blocked", "leave"] satisfies readonly Open[];

/** 창을 연 버튼이 저장 뒤 사라지면(주소 등록 타일 · 해제한 팬의 줄) 창이 초점을 돌려줄 곳이 없어 페이지 맨 앞으로 떨어진다 — 다음에 누를 곳으로 옮긴다 */
type FocusAfter = { to: "address" } | { to: "blocked"; index: number } | null;

/** 받기 설정 줄의 상태 뱃지(점 + 글자, design-rules 41절) — 초록 받는 중 · 노랑 쉬는 중 · 회색 확인 중 */
function StateBadge({ tone, text }: { tone: "success" | "warn" | "plain"; text: string }) {
  return <span className={statusTagClass(tone, `tag--dot ${s.badge}`)}>{text}</span>;
}

/** 타일 앞 아이콘(40, 바탕 없음 — design-rules 「아이콘을 담은 작은 칸에는 바탕을 두지 않는다」) */
function RowIcon({ name }: { name: SettingsIcon }) {
  return (
    <span className={s.rowIco} aria-hidden="true">
      <SettingsIconSvg name={name} className={s.rowIcoSvg} />
    </span>
  );
}

/** 여닫는 버튼의 화살표 */
function Chevron() {
  return (
    <svg data-icon="line" className={rows.chev} viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** 주소 끝 #이름 — 다른 화면으로 옮겨진 칸이면 그리로 보내고, 이 화면의 줄이면 그 줄로 간다. 열리는 줄(받기 설정·차단한 팬·회원 탈퇴)이면 연다 */
function useOpenForHash(open: (which: Open) => void): void {
  useEffect(() => {
    const go = () => {
      const id = currentHashId();
      if (!id) return;
      const moved = movedCreatorSectionHref(CREATOR_SETTINGS, id);
      if (moved) {
        window.location.replace(moved);
        return;
      }
      if (OPENABLE.includes(id)) open(id as Open);
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [open]);
}

/** 구역 1 타일 하나. action 이 없으면(확인 대기) 버튼 자리에 상태만 */
type Tile = { key: string; icon: SettingsIcon; title: string; desc: string; action: ReactNode; counts: boolean };

export function CreatorSettingsPage({
  address,
  sealingKeyPem,
  blockedFans,
  receiving,
  hardItems,
  today,
  signatureLink,
  channelTodo,
  security,
  leave,
}: {
  /** 「로그인·보안」 카드 안쪽 — 비밀번호 · 휴대폰 번호 줄(앱 레이어가 넘긴다) */
  security: ReactNode;
  /** 회원 탈퇴를 누르면 열리는 칸 — 본인 탈퇴 칸(my-account INV-A17) */
  leave: ReactNode;
  /** 승인 서명 연결 여부와 연결한 때(approval-signature INV-S16) — 등록한 이름·생년월일·번호는 오지 않는다 */
  signatureLink: MySignatureLink;
  /** 채널 타일 — 처리할 일 줄과 같은 판정. 채널이 없으면 만들기, 인증을 마치지 않았으면 인증(확인 대기 포함), 끝났으면 null */
  channelTodo: ChannelTodo | null;
  /** 받는 상태 — 로그인한 크리에이터 본인 것(creator-receiving). 생일·기념일은 내 팬꾹 설정 프로필 탭 */
  receiving: MyCreatorReceiving;
  /** 살아 있는 받기 어려운 품목 — 로그인한 크리에이터 본인 것(hard-items). 없거나 끝났으면 null */
  hardItems: MyHardItems | null;
  /** 한국 시간 오늘 — 서버가 정해 넘긴다(다시 받는 날 범위) */
  today: CalendarDate;
  address: MyAddressStatus;
  /** 주소 봉인 공개키(PEM). 없으면 주소 입력 대신 안내만 보인다. */
  sealingKeyPem: string | null;
  blockedFans: readonly BlockedFan[];
}) {
  const router = useRouter();
  const uid = useId();
  const f = (name: string) => `${uid}-${name}`;
  const [open, setOpen] = useState<Open | null>(null);
  useOpenForHash(setOpen);
  const toggle = (which: Open) => setOpen((cur) => (cur === which ? null : which));
  const singleOpen: SingleOpen = { open, toggle: (key) => (isOpenKey(key) ? toggle(key) : undefined) };
  const [sheet, setSheet] = useState<SheetState>(null);
  const [addressRegistered, setAddressRegistered] = useState(address.registered);
  // 등록한 주소의 이름표와 바꾼 날 — 주소 자체는 본인에게도 보이지 않는다(address-protection INV-P16)
  const [addressOnFile, setAddressOnFile] = useState({ label: address.label, updatedAt: address.updatedAt });
  // 저장된 뒤에만 띄우는 확인 문구 — 바꾼 뒤에도 같은 「등록됨」이라 문구가 없으면 바뀌었는지 알 수 없다
  const [addressMsg, setAddressMsg] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(blockedFans);
  const [saving, setSaving] = useState(false);
  const [unblockError, setUnblockError] = useState<string | null>(null);
  const focusAfter = useRef<FocusAfter>(null);
  const addressBtnRef = useRef<HTMLButtonElement>(null);
  const blockedRowRef = useRef<HTMLDivElement>(null);
  const fansRef = useRef<HTMLUListElement>(null);
  // 저장 뒤 그려진 화면에서 초점을 옮긴다. 창은 자식이라 이보다 먼저 닫힌다(창이 돌려줄 버튼이 남아 있으면 그 버튼이 다시 받는다)
  useEffect(() => {
    const want = focusAfter.current;
    if (!want) return;
    focusAfter.current = null;
    if (want.to === "address") {
      addressBtnRef.current?.focus();
      return;
    }
    // 해제한 팬 다음 사람의 「차단 해제」, 마지막이었으면 그 앞 사람, 아무도 없으면 「차단한 팬 — 없음」 줄
    const left = fansRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [];
    (left.length > 0 ? left[Math.min(want.index, left.length - 1)] : blockedRowRef.current)?.focus();
  });

  const openAddressSheet = () => {
    setAddressMsg(null);
    setSheet({ kind: "address" });
  };

  // 서버에 저장된 뒤에만 목록에서 뺀다. 실패하면 창을 닫지 않고 이유를 보인다.
  const confirmUnblock = async (fan: BlockedFan) => {
    if (saving) return;
    setSaving(true);
    setUnblockError(null);
    const r = await sendUnblock(fan.blockId);
    setSaving(false);
    if (r.kind === "ok") {
      focusAfter.current = { to: "blocked", index: blocked.findIndex((b) => b.blockId === fan.blockId) };
      setBlocked((list) => list.filter((b) => b.blockId !== fan.blockId));
      setSheet(null);
      return;
    }
    if (r.kind === "login") {
      router.push("/login");
      return;
    }
    setUnblockError(r.kind === "refused" ? r.message : "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  };

  // 구역 1 — 아직 하지 않은 일. 순서: 채널(선물이 들어오는 조건) → 카카오톡 연결 → 주소(둘은 승인할 때의 조건)
  const tiles: Tile[] = [];
  if (channelTodo?.kind === "channel_create") {
    tiles.push({
      key: "channel",
      icon: "gift",
      title: "내 팬꾹 만들기",
      desc: "선물함과 팬꾹 링크는 내 팬꾹을 만든 뒤 쓸 수 있어요.",
      action: (
        <Link className="btn" href={CREATOR_CHANNEL_CREATE_PATH}>
          만들기
        </Link>
      ),
      counts: true,
    });
  } else if (channelTodo?.kind === "channel_verify") {
    const waiting = channelTodo.stage === "waiting";
    tiles.push({
      key: "channel",
      icon: "shield",
      title: "본인 채널 인증",
      desc: waiting
        ? "팬꾹이 채널에 올린 링크를 확인하고 있어요."
        : channelTodo.stage === "rejected"
          ? "지난 요청이 반려됐어요. 사유를 확인하고 다시 요청해 주세요."
          : "사칭을 막기 위해 활동 채널이 본인 것인지 확인해요.",
      // 확인 대기는 할 일이 없다 — 누를 것 없이 상태만(사용자 지시)
      action: waiting ? (
        <StateBadge tone="plain" text="확인 중" />
      ) : (
        <Link className="btn" href={CREATOR_CHANNEL_VERIFY_PATH} aria-label="본인 채널 인증">
          인증
        </Link>
      ),
      counts: !waiting,
    });
  } else if (channelTodo?.kind === "channel_locked") {
    // 인증 전인데 더 요청할 수 없다 — 누를 것이 없어 세지 않고 상태만 둔다. 타일을 없애면 아직 선물을 못 받는데도 할 일이 끝난 화면이 된다(결정 fankkuk-20261206-18-d1)
    tiles.push({
      key: "channel",
      icon: "shield",
      title: "본인 채널 인증",
      desc: "이 채널로는 더 요청할 수 없어요. 1:1 문의를 이용해 주세요.",
      action: <StateBadge tone="plain" text="신청 마감" />,
      counts: false,
    });
  }
  if (!signatureLink.linked) {
    tiles.push({
      key: "signature",
      icon: "chat",
      title: "카카오톡 인증 알림 연결",
      desc: "선물 승인 요청을 카카오톡으로 받기 위한 연결이에요.",
      action: (
        <Link className="btn" href={CREATOR_SIGNATURE_LINK} aria-label="카카오톡 인증 알림 연결">
          연결
        </Link>
      ),
      counts: true,
    });
  }
  if (!addressRegistered) {
    tiles.push({
      key: "address",
      icon: "pin",
      title: "주소 등록",
      desc: "주소는 암호화해 보관하고, 승인한 선물을 배송할 때만 확인해요.",
      action: (
        <button className="btn" type="button" onClick={openAddressSheet}>
          주소 등록
        </button>
      ),
      counts: true,
    });
  }
  const left = tiles.filter((t) => t.counts).length;
  const resting = isResting(receiving.resumeOn, today);

  return (
    <div className={s.root}>
      <header className="page-head">
        <h1 className="ph-title" id={f("h")}>
          계정 설정
        </h1>
      </header>

      {/* #more — 카카오톡 인증 알림 연결 화면의 「이전」·「확인」이 돌아오는 자리 */}
      <div className={secs.page} id="more">
        {tiles.length > 0 ? (
          <section className={secs.sec} aria-labelledby={f("todo")} data-settings-todo="">
            <div className={l.secHead}>
              {/* 남은 일이 없고 확인 대기만 있으면 할 일을 시키지 않는다 — 제목이 기다리는 일을 말한다 */}
              <h2 className={secs.secT} id={f("todo")}>
                {left > 0 ? "선물을 받으려면 먼저 해 주세요" : channelTodo?.kind === "channel_locked" ? "채널 인증을 마쳐야 선물을 받을 수 있어요" : "본인 채널 인증만 남았어요"}
              </h2>
              {left > 0 ? <span className={l.left}>{left}개 남음</span> : null}
            </div>
            <div className={l.tiles} data-count={tiles.length}>
              {tiles.map((t) => (
                // 등록 전에는 #address(처리할 일 「배송지 등록」·홈 한 줄이 여는 주소)가 이 타일이다 — 줄에는 버튼이 없어 줄로 내려가면 누를 곳이 화면 밖에 남는다(2026-12-06 리뷰)
                <div key={t.key} className={`${panel.card} ${l.tile}`} data-todo={t.key} id={t.key === "address" ? "address" : undefined}>
                  <RowIcon name={t.icon} />
                  <div className={l.tileText}>
                    <h3 className={l.tileT}>{t.title}</h3>
                    <p className={l.tileD}>{t.desc}</p>
                  </div>
                  <div className={l.tileAct}>{t.action}</div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section className={`${secs.sec} ${secs.secRows}`} aria-labelledby={f("gift")}>
          <h2 className={secs.secT} id={f("gift")}>
            선물 받기
          </h2>
          <div className={`${panel.card} ${secs.rowsCard}`}>
            <div className={rows.list}>
              <div className={rows.item} data-row="signature" data-signature-link={signatureLink.linked ? "linked" : "unlinked"}>
                <div className={rows.row}>
                  <span className={rows.name}>카카오톡 인증 알림</span>
                  <span className={signatureLink.linked ? rows.val : `${rows.val} ${rows.empty}`}>
                    {signatureLink.linked ? `연결됨${signatureLink.linkedAt ? ` · ${formatDate(signatureLink.linkedAt)}` : ""}` : "연결 전"}
                  </span>
                  {/* 연결 전이면 버튼은 위 타일에만 — 같은 일을 하는 버튼을 한 화면에 두 번 두지 않는다(2026-12-06 사용자 「추천대로」, design-prompt 9-4·1-2) */}
                  {signatureLink.linked ? (
                    <div className={rows.act}>
                      <Link className="btn btn--line btn--sm" href={CREATOR_SIGNATURE_LINK} aria-label="카카오톡 인증 알림 다시 연결">
                        다시 연결
                      </Link>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className={rows.item} id={addressRegistered ? "address" : undefined} data-row="address">
                <div className={rows.row}>
                  <span className={rows.name}>주소</span>
                  <span className={addressRegistered ? rows.val : `${rows.val} ${rows.empty}`} data-address-on-file={addressRegistered ? "" : undefined}>
                    {addressRegistered ? addressOnFileText(addressOnFile) : "등록 전"}
                  </span>
                  {/* 등록 전이면 버튼은 위 타일에만(위 카카오톡 줄과 같은 까닭) */}
                  {addressRegistered ? (
                    <div className={rows.act}>
                      <button ref={addressBtnRef} className="btn btn--line btn--sm" type="button" onClick={openAddressSheet}>
                        주소 변경
                      </button>
                    </div>
                  ) : null}
                </div>
                <p className={`okmsg ${rows.after}`} role="status">
                  {addressMsg ?? ""}
                </p>
              </div>

              <div className={rows.item} id="receiving" data-row="receiving">
                <div className={rows.row}>
                  <span className={rows.name}>받기 설정</span>
                  <span className={rows.val}>{resting ? <StateBadge tone="warn" text="쉬는 중" /> : <StateBadge tone="success" text="받는 중" />}</span>
                  <div className={rows.act}>
                    <button
                      className="btn btn--line btn--sm"
                      type="button"
                      aria-expanded={open === "receiving"}
                      aria-controls={open === "receiving" ? f("recv") : undefined}
                      aria-label={open === "receiving" ? "받기 설정 닫기" : "받기 설정 보기"}
                      onClick={() => toggle("receiving")}
                    >
                      {open === "receiving" ? "닫기" : "설정 보기"}
                      <Chevron />
                    </button>
                  </div>
                </div>
                {open === "receiving" ? (
                  <div className={rows.panel} id={f("recv")}>
                    <ReceivingSection initial={receiving} today={today} />
                    <HardItemsSection initial={hardItems} today={today} />
                  </div>
                ) : null}
              </div>

              {/* 0명이면 해제 뒤 초점이 이 줄로 온다 — 누를 것은 없지만 「없음」을 읽어 준다 */}
              <div className={rows.item} id="blocked" data-row="blocked" ref={blockedRowRef} tabIndex={blocked.length > 0 ? undefined : -1}>
                <div className={rows.row}>
                  <span className={rows.name}>차단한 팬</span>
                  <span className={blocked.length > 0 ? rows.val : `${rows.val} ${rows.empty}`}>{blocked.length > 0 ? `${blocked.length}명` : "없음"}</span>
                  <div className={rows.act}>
                    {/* 0명이면 열 것이 없다 — 버튼·화살표를 두지 않는다(사용자 지시) */}
                    {blocked.length > 0 ? (
                      <button
                        className="btn btn--line btn--sm"
                        type="button"
                        aria-expanded={open === "blocked"}
                        aria-controls={open === "blocked" ? f("blocked") : undefined}
                        aria-label={open === "blocked" ? "차단한 팬 목록 닫기" : "차단한 팬 목록 보기"}
                        onClick={() => toggle("blocked")}
                      >
                        {open === "blocked" ? "닫기" : "목록 보기"}
                        <Chevron />
                      </button>
                    ) : null}
                  </div>
                </div>
                {blocked.length > 0 && open === "blocked" ? (
                  <div className={rows.panel} id={f("blocked")}>
                    <ul className={s.fans} ref={fansRef}>
                      {blocked.map((fan, i) => (
                        <li key={fan.blockId}>
                          <FaceAvatar index={i} className={s.face} />
                          <div className={s.fanWho}>
                            <p className={`t-strong ${s.fanName}`}>{fan.fanNickname}</p>
                            <p className="t-meta">{formatDate(fan.blockedAt)} 차단</p>
                          </div>
                          <button
                            className="btn btn--line btn--sm"
                            type="button"
                            aria-label={`${fan.fanNickname}님 차단 해제`}
                            onClick={() => {
                              setUnblockError(null);
                              setSheet({ kind: "unblock", fan });
                            }}
                          >
                            차단 해제
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="t-meta">차단을 해제해도 주소는 공개되지 않습니다. 새 선물은 건별로 카카오톡 서명을 거쳐 승인해야 배송됩니다.</p>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          {/* 늘 보이는 사칭 연락 안내(사용자 지시 — 카드 아래 작은 글) */}
          <p className={secs.note}>팬꾹은 채팅·이메일·전화로 주소를 요청하지 않아요. 주소를 다시 입력하라는 연락에는 응답하지 마세요.</p>
        </section>

        <section className={`${secs.sec} ${secs.secRows}`} id="security" aria-labelledby={f("sec")}>
          <h2 className={secs.secT} id={f("sec")}>
            로그인·보안
          </h2>
          <div className={`${panel.card} ${secs.rowsCard}`}>
            <SingleOpenProvider value={singleOpen}>{security}</SingleOpenProvider>
          </div>
        </section>

        <div className={secs.leave} id="leave">
          <button className="btn btn--text btn--sm" type="button" aria-expanded={open === "leave"} aria-controls={open === "leave" ? f("leave") : undefined} onClick={() => toggle("leave")}>
            회원 탈퇴
          </button>
          {/* 닫으면 칸을 지운다 — 입력한 비밀번호가 화면에 남지 않는다 */}
          {open === "leave" ? (
            <div className={secs.leaveBody} id={f("leave")}>
              {leave}
            </div>
          ) : null}
        </div>
      </div>

      <BottomSheet
        open={sheet !== null}
        title={sheet?.kind === "unblock" ? `${sheet.fan.fanNickname}님의 차단을 해제할까요?` : addressRegistered ? "주소를 바꿀까요?" : "주소를 등록할까요?"}
        onClose={() => setSheet(null)}
      >
        {sheet?.kind === "unblock" ? (
          <>
            <p>차단을 해제하면 이 팬이 다시 선물을 보낼 수 있습니다. 기존 선물의 처리 상태는 변경되지 않습니다.</p>
            <p className={`t-meta ${s["sheet-sub"]}`}>새 선물도 건별로 카카오톡 서명을 거쳐 승인해야 배송을 위해 주소를 확인할 수 있습니다.</p>
            {unblockError ? (
              <p className={`err ${s["sheet-err"]}`} role="alert">
                {unblockError}
              </p>
            ) : null}
            <div className={s["sheet-btns"]}>
              <button className="btn btn--line" type="button" onClick={() => setSheet(null)}>
                취소
              </button>
              <button className="btn" type="button" aria-disabled={saving} onClick={() => void confirmUnblock(sheet.fan)}>
                {saving ? "저장 중…" : "차단 해제"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>주소 {addressRegistered ? "변경" : "등록"}에는 카카오톡 인증서 서명이 필요합니다. 로그인만으로는 처리할 수 없습니다.</p>
            <p className={`t-meta ${s["sheet-sub"]}`}>
              {addressRegistered
                ? "새 주소는 입력한 기기에서 암호화한 뒤 전송합니다. 송장 출력 전인 선물부터 변경된 주소로 배송됩니다."
                : "주소는 입력한 기기에서 암호화한 뒤 전송합니다. 송장 출력 전인 선물부터 등록한 주소로 배송됩니다."}
            </p>
            {sealingKeyPem ? (
              <AddressChangeForm
                creatorId={address.creatorId}
                sealingKeyPem={sealingKeyPem}
                initialLabel={addressOnFile.label}
                onSaved={(label) => {
                  // 서버에 저장된 뒤에만 「등록됨」으로 바꾼다. 타일에서 열었으면 타일이 사라지므로 초점은 줄의 「주소 변경」으로
                  focusAfter.current = { to: "address" };
                  setAddressMsg(addressRegistered ? "주소가 변경되었습니다." : "주소가 등록되었습니다.");
                  setAddressRegistered(true);
                  setAddressOnFile({ label, updatedAt: new Date().toISOString() });
                  setSheet(null);
                  router.refresh();
                }}
                onCancel={() => setSheet(null)}
                onLoginExpired={() => router.push("/login")}
              />
            ) : (
              <>
                <p className={`err ${s["sheet-err"]}`} role="status">
                  {ADDRESS_KEY_MISSING_TEXT}
                </p>
                <div className={s["sheet-btns"]}>
                  <button className="btn btn--line" type="button" onClick={() => setSheet(null)}>
                    취소
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </BottomSheet>
    </div>
  );
}
