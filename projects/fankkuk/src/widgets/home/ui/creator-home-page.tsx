import Link from "next/link";
import type { ReactNode } from "react";
import { CHANNEL_VERIFY_LINE, CREATOR_ACTION_CENTER_HREF, creatorActionHref, type CreatorActionItem } from "@/entities/action-item/model/creator-action-items";
import { printLabelOf, type AddressAccessEntry } from "@/entities/address/model/access-log";
import type { CreatorColors } from "@/entities/creator/model/creator-color";

import { CREATOR_GIFT_PROGRESS_HREF } from "@/entities/gift-progress/model/progress-href";
import type { FanGiftView } from "@/entities/order/model/fan-view";

import { NO_ADDRESS_ASK } from "@/shared/config/site-copy";
import { formatDateTime } from "@/shared/lib/format/datetime";
import { ShieldIcon } from "@/shared/ui/shield-icon";
import type { StatusTone } from "@/shared/ui/status-tone";
import { EmptyCard, NoticesSlot, RoleHome, SlotSection, StatusBadge, type FrontNotice, type FrontTile } from "./front-slots";
import welcome from "./creator-welcome.module.css";
import h from "./home.module.css";
import { KeepTail } from "@/shared/ui/keep-tail";

export type CreatorHomeProfile = {
  name: string;
  intro: string;
  photoUrl: string | null;
  initial: string;
  backgroundUrl: string | null;
  colors: CreatorColors;
  fanName: string;
  symbolUrl: string | null;
};

/** 상태 이름은 기존 표시 함수를 라우트에서 적용한 값이다. tone = 뱃지 색 갈래(없으면 회색). href = 그 줄만 다른 곳으로 갈 때(없으면 묶음의 주소) */
/** titleKeep = 좁은 화면에서도 한 줄로 묶을 제목 끝 구절(KeepTail) */
export type HomeProgressRow = { id: string; title: string; titleKeep?: string; description: string; status: string; tone?: StatusTone; href?: string; security?: boolean };

type Props = {
  profile: CreatorHomeProfile;
  accountHref: string;
  actionCount: number | null;
  actions?: readonly CreatorActionItem[] | null;
  accessLog: readonly AddressAccessEntry[];
  notices: readonly FrontNotice[];
  ongoingCount: number | null;
  progressRows?: readonly HomeProgressRow[];
  sentGifts: readonly FanGiftView[];
  banner?: ReactNode;
};

export const CREATOR_HOME_LOG_ROWS = 1;
const ACTION_LABEL: Record<CreatorActionItem["kind"], string> = {
  channel_create: "만들기 전", channel_verify: CHANNEL_VERIFY_LINE.idle.status, address_register: "등록 전", signature_link: "연결 전", approval: "승인 대기", bluetooth: "확인할 선물", tracker: "확인할 선물", unconfirmed: "내 상자 찾기",
  difference: "추가 결제", missing_box: "내 상자 찾기", return_address: "반송 주소 확인", unpaid: "결제 대기",
};
const countNote = (n: number | null) => n === null ? "" : `${n}건`;

function Chev() {
  return (
    <svg data-icon="line" className={h.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

/** 한 줄 목록 — 팬 홈 진행 중인 선물과 같은 흰 카드 묶음. 줄 전체가 누르는 칸, 상태는 색 뱃지(점 + 글자, 35절) */
function SummaryRows({ rows, href, label }: { rows: readonly HomeProgressRow[]; href: string; label: string }) {
  return (
    <ul className={h.rows} aria-label={label}>
      {rows.slice(0, 3).map((row) => (
        <li key={row.id}>
          <Link href={row.href ?? href} className={row.security ? `${h.row} ${h.secRow}` : h.row} data-security={row.security ? "" : undefined}>
            {row.security ? <ShieldIcon className={h.shield} /> : null}
            <span className={h.w}>
              <b>
                <KeepTail text={row.title} keep={row.titleKeep} />
              </b>
              {row.description ? <span>{row.description}</span> : null}
            </span>
            <StatusBadge tone={row.tone ?? "plain"} text={row.status} />
            <Chev />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 홈 「지금 할 일」 한 줄 — 채널 만들기 줄은 가입 단계 화면, 배송지 등록 줄은 설정의 주소 칸, 승인 서명 연결 줄(signup INV-U20)은 연결 화면으로, 나머지는 처리할 일 화면으로 간다 */
export function creatorActionRows(actions: readonly CreatorActionItem[]): HomeProgressRow[] {
  return actions.map(creatorActionRow);
}

/** 크리에이터 할 일 한 줄 — 크리에이터 홈 「지금 할 일」 줄과 메인 개인 카드 첫 줄이 같은 글을 쓴다 */
export function creatorActionRow(item: CreatorActionItem): HomeProgressRow {
  // signup INV-U21: 채널을 만들기 전 — 가입 4단계(채널 만들기)로
  if (item.kind === "channel_create") {
    return { id: item.kind, title: "내 팬꾹 만들기", description: "선물함과 팬꾹 링크는 내 팬꾹을 만든 뒤 쓸 수 있습니다", status: ACTION_LABEL[item.kind], tone: "warn", href: creatorActionHref(item) };
  }
  // signup INV-U23: 채널은 있고 채널 인증을 마치지 않음(확인 대기 포함) — 프로필 「채널」 탭의 확인 칸으로
  if (item.kind === "channel_verify") {
    // 보안 줄(design-rules 53절) — 연초록 면 + 방패, 제목 + 보조 한 줄(시안 channel-verify-gift-gate-20261204 [3] B안·[4])
    const line = CHANNEL_VERIFY_LINE[item.stage];
    return { id: item.kind, title: line.title, titleKeep: line.keep, description: line.note, status: line.status, tone: "success", href: creatorActionHref(item), security: true };
  }
  // signup INV-U22: 주소가 없음 — 설정의 주소 칸으로
  if (item.kind === "address_register") {
    return { id: item.kind, title: "배송지 등록", description: "선물을 받으려면 주소가 필요합니다", status: ACTION_LABEL[item.kind], tone: "warn", href: creatorActionHref(item) };
  }
  if (item.kind === "signature_link") {
    return { id: item.kind, title: "카카오톡 인증 알림 연결", description: "선물을 받으려면 연결이 필요합니다", status: ACTION_LABEL[item.kind], tone: "warn", href: creatorActionHref(item) };
  }
  return {
    id: `${item.kind}-${item.orderNo}-${"boxId" in item ? item.boxId ?? "" : "shareId" in item ? item.shareId ?? "" : "boxSeq" in item ? item.boxSeq : ""}`,
    title: `${"nickname" in item ? item.nickname : item.creatorName}님`,
    description: "itemKind" in item ? item.itemKind : item.orderNo,
    status: ACTION_LABEL[item.kind],
    tone: "warn",
  };
}

export function CreatorHomePage({ profile, actionCount, actions, accessLog, notices, ongoingCount, progressRows = [], sentGifts, banner = null }: Props) {
  const tiles: FrontTile[] = [
    { href: CREATOR_ACTION_CENTER_HREF, label: "지금 할 일", note: countNote(actionCount), icon: "icon-approve" },
    { href: CREATOR_GIFT_PROGRESS_HREF, label: "선물 현황", note: ongoingCount === null ? "" : `진행 중 ${ongoingCount}건`, icon: "icon-gift" },
    { href: "/gifts", label: "보낸 선물", note: `${sentGifts.length}개`, icon: "icon-truck" },
    { href: "/creator/log", label: "주소 열람 기록", note: "배송지 열람 내역", icon: "icon-help" },
  ];
  const actionRows: HomeProgressRow[] = creatorActionRows(actions ?? []);
  return (
    <RoleHome hero={
      <div className={welcome.col}>
        <section className={welcome.hero} aria-labelledby="hero-title">
          <div className={welcome.copy}>
            <p className={welcome.label}>나의 팬꾹</p>
            <h1 id="hero-title">{profile.name}님, <span className={welcome.greeting}>반가워요</span></h1>
            <p className={welcome.description}>팬들이 보낸 선물과 승인 요청을 여기서 확인하세요.</p>
          </div>
          {/* 2026-11-27 사용자: 팬덤 이름 칸·고양이 그림을 빼고 다시 배치 — 왼쪽 인사, 오른쪽(좁으면 아래) 지금 할 일 상태 하나 */}
          {actionCount !== null ? <p className={welcome.state}>
              {actionCount === 0
                ? <span className={welcome.done}><svg data-icon="line" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>지금 할 일이 없습니다</span>
                : <Link className={welcome.go} href={CREATOR_ACTION_CENTER_HREF}>지금 할 일 {actionCount}건 확인하기 →</Link>}
          </p> : null}
        </section>
      </div>
    } tiles={tiles} tilesLabel="내 바로가기" tilesClassName={welcome.tiles} banner={banner}>
      <SlotSection id="creator-actions" title="지금 할 일" meta={countNote(actionCount)} more={{ href: CREATOR_ACTION_CENTER_HREF, label: "지금 할 일 모두 보기" }}>
        {actionRows.length > 0 ? <SummaryRows rows={actionRows} href={CREATOR_ACTION_CENTER_HREF} label="지금 할 일" /> : <EmptyCard icon="check" text={actionCount === null ? "지금 할 일을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." : "지금 할 일이 없습니다."} />}
      </SlotSection>
      <SlotSection id="creator-progress" title="진행 중인 선물" meta={countNote(ongoingCount)} more={{ href: CREATOR_GIFT_PROGRESS_HREF, label: "선물 현황 모두 보기" }}>
        {progressRows.length > 0 ? <SummaryRows rows={progressRows} href={CREATOR_GIFT_PROGRESS_HREF} label="진행 중인 선물" /> : <EmptyCard icon="gift" text={ongoingCount === null ? "선물 현황을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." : "진행 중인 선물이 없습니다."} />}
      </SlotSection>
      <SlotSection id="creator-log" title="최근 열람 기록" more={{ href: "/creator/log", label: "열람 기록 모두 보기" }}>
        {accessLog.length > 0 ? (
          <>
            <SummaryRows href="/creator/log" label="최근 열람 기록" rows={accessLog.map((entry) => { const print = printLabelOf(entry.printNo, entry.released); return { id: `${entry.orderNo}-${entry.at}-${entry.printNo}`, title: "배송지 열람 기록", description: `${entry.orderNo} · ${formatDateTime(entry.at)}`, status: print.text, tone: entry.released ? "danger" : "plain" }; })} />
            <p className={`t-meta ${h.secFoot}`}>{NO_ADDRESS_ASK}</p>
          </>
        ) : (
          <EmptyCard icon="eye" text="주소 열람 기록이 없습니다.">
            <p>{NO_ADDRESS_ASK}</p>
            {/* 다음 행동 하나(design-prompt 9-2) — 주소를 언제 누가 여는지 설명하는 보안 안내로. 팬 홈 빈 칸의 버튼과 같은 모양 */}
            <p className={h.emptyAct}>
              <Link className="btn btn--line btn--sm" href="/security">
                보안 안내
              </Link>
            </p>
          </EmptyCard>
        )}
      </SlotSection>
      <NoticesSlot notices={notices} cardEmpty />
    </RoleHome>
  );
}
