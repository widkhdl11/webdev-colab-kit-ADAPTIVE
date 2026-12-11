"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  CHANNEL_PLATFORM_LABEL,
  CHANNEL_PLATFORMS,
  CHANNEL_URL_EXAMPLES,
  CHANNEL_URL_MESSAGE,
  isFankkukAddress,
  parseChannelUrl,
  type ChannelPlatform,
} from "@/entities/creator/model/channel-url";
import { saveLinkHandle } from "@/entities/creator/api/link-handle-client";
import { HANDLE_LOCK_DAYS, HANDLE_MAX, LINK_HOST, linkText } from "@/entities/creator/model/creator-handle";
import {
  myVerificationPanel,
  PANEL_STAGE_TAG,
  panelNoticeParts,
  recheckNotice,
  type MyVerification,
  type MyVerificationPanel,
  type MyVerificationState,
  type PanelTagTone,
} from "@/entities/creator/model/creator-verification";
import { linkMakerState } from "@/entities/creator/model/link-availability";
import { checkNameAvailability } from "@/entities/session/api/name-check-client";
import { createAvailabilityWatcher, type AvailabilityState } from "@/shared/lib/availability/availability-watcher";
import { formatDotDate } from "@/shared/lib/format/datetime";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import { CopyButton } from "@/shared/ui/copy-button";
import { ShieldIcon } from "@/shared/ui/shield-icon";
import { sendVerification } from "../api/send-verification";
import type { VerificationAction } from "../model/run-verification-action";
import s from "./verification-panel.module.css";

// 크리에이터 「본인 채널 인증」 카드 안쪽 (creator-verification INV-V2·V9·V10·V15·V17·V19·V20·V22).
// 2026-12-07 배치 재작업(UX 명세 creator-profile 「2026-12-07 바뀌는 것」, 카드 fankkuk-20261207-2-d1·d2, design-prompt 9·16·17절):
// 카드 하나에 번호 1(팬꾹 링크 올리기) · 2(활동 채널 주소) 를 세로 선으로 잇고, 구분선 밑에 왼쪽 한 줄 + 오른쪽 「채널 인증 요청」.
// - 확인 중 · 채널 인증 완료 · 링크 확인 필요는 값만 보인다(9-5·9-8). 완료는 「채널 변경」으로 1·2 를 연다.
// - 요청 버튼은 늘 켜 두고 누를 때 판정한다(17-3의 4)·5)). 채운 버튼은 이 카드에 요청 하나(17-5의 4)).
// - 플랫폼 칩은 주소 칸의 예시 글자만 바꾼다 — 보내는 값은 주소 하나이고 플랫폼은 주소에서 알아낸다(parseChannelUrl · DB 가 다시 판정).
// 남은 요청 횟수는 어디에도 보이지 않는다(INV-V15). 상태 · 뱃지 · 알림 문구는 entities 모델이 정하고 여기서는 그리기만 한다.
// 바깥 카드(제목 h2 · 상태 뱃지)는 widgets/creator-account 의 CreatorChannelOwnerRow 가 그린다.

type Note = { tone: "ok" | "error"; text: string } | null;

type Props = {
  state: MyVerificationState;
  rows: readonly MyVerification[];
  /** 로그인 아이디 — 팬꾹 링크가 이것과 같으면 서버에 묻지 않고 「로그인 아이디와 다르게」(signup INV-U14 S14e). 모르면 null(저장 때 DB 가 거부한다) */
  loginId: string | null;
};

const TAG_CLASS: Record<PanelTagTone, string> = {
  state: s["tag-state"],
  wait: s["tag-wait"],
  rej: s["tag-rej"],
  off: s["tag-off"],
  ok: s["tag-ok"],
  warn: s["tag-wait"],
};

/** 지금 상태 뱃지 하나 — 바깥 카드 제목 옆에 */
export function VerificationStageTag({ state, rows }: { state: MyVerificationState; rows: readonly MyVerification[] }) {
  const tag = PANEL_STAGE_TAG[myVerificationPanel(state, rows).stage];
  return <span className={`${s.tag} ${TAG_CLASS[tag.tone]}`}>{tag.label}</span>;
}

// 인증 전에는 선물을 받을 수 없다(INV-V22) — 확인 전 상태의 머리 아래 한 줄
const LEAD = "인증을 마쳐야 선물을 받을 수 있습니다.";
// 2026-12-11 사용자: 채널 주소만 보내고 팬꾹 링크를 올리지 않는 요청이 많다 — 왜 올려야 하는지를 1단계 맨 위에 둔다. 「방송국(채널)」은 사용자 지시 표기.
// 같은 날 「사칭방지를 조금 더 강조」 — 앞머리만 굵게 + 채널 인증 보안 줄과 같은 방패 아이콘(signup INV-U23)
const WHY_HEAD = "사칭을 방지";
const WHY_REST = "하기 위해 방송국(채널)에 팬꾹 링크를 등록해 주세요.";
const PLACE_LINE = "채널 소개나 프로필의 링크 칸 한 곳에 올려 주세요.";
const REQUEST_LINE = "요청하면 운영자가 채널에서 링크를 확인해요.";
const RECHECK_LINE = "링크를 다시 올린 뒤 요청하면 운영자가 다시 확인해요.";
const WAITING_VERIFY = "운영자가 확인하면 채널 인증이 끝나고, 그때부터 선물을 받을 수 있습니다.";
const WAITING_MOVE = "운영자가 확인하기 전까지는 지금 채널로 표시되고 새 선물을 받을 수 없어요.";
const MOVE_LEAD = "새 채널로 다시 인증받아야 해요. 확인 중에는 지금 채널로 표시되고 새 선물을 받을 수 없어요.";
const EMPTY_URL = "링크를 올린 채널 주소를 입력해 주세요.";
const EXAMPLE_NOTE = "이해를 돕기 위한 가상 채널 예시예요.";
const LINK_EMPTY = "만들 팬꾹 링크 주소를 입력해 주세요.";
const LINK_CHECKING = "쓸 수 있는 주소인지 확인하고 있어요. 확인이 끝나면 다시 눌러 주세요.";

/**
 * 반려 · 승인 취소 · 신청 마감 · 링크 확인 필요 상자 — 제목(상태 색, 「반려 사유」 등) 아래 사유 값을 크게 따로 둔다(사용자 2026-12-07 「사유가 눈에 잘 띄게」).
 * 반려·취소·마감은 빨강(오류·거절 색), 링크 확인 필요는 노랑(주의 색). 색만으로 알리지 않게 앞에 「!」 원.
 */
function NoticeBox({ tone, title, reason, detail }: { tone: "danger" | "warn"; title: string; reason: string | null; detail: string | null }) {
  return (
    <div className={`${s.err} ${tone === "warn" ? s.errWarn : ""}`} role="alert">
      <span className={s.mark} aria-hidden="true">
        !
      </span>
      <div className={s.errBody}>
        <p className={s.errTitle}>{title}</p>
        {reason ? (
          <p className={s.errReason}>{reason}</p>
        ) : null}
        {detail ? <p className={s.errDetail}>{detail}</p> : null}
      </div>
    </div>
  );
}

function NoteLine({ note }: { note: Note }) {
  if (!note) return null;
  return note.tone === "ok" ? (
    <p className={s.ok}>{note.text}</p>
  ) : (
    <p className={s.msg}>
      <span className={s.mark} aria-hidden="true">
        !
      </span>
      {note.text}
    </p>
  );
}

/** 복사 — 밑줄 글자 버튼(design-rules 58절 「복사는 밑줄 글자」, 카드 d1 답 5) */
function CopyLink({ handle }: { handle: string }) {
  return (
    <span className={s.copy}>
      <CopyButton
        className="btn btn--text btn--sm"
        text={`https://${linkText(handle)}`}
        label="복사"
        ariaLabel="팬꾹 링크 복사"
        copiedMessage="팬꾹 링크가 복사되었습니다."
        failedMessage="링크를 복사하지 못했습니다. 주소를 선택해 직접 복사해 주세요."
      />
    </span>
  );
}

/** 번호 하나 — 번호 원 + 제목(h3) + 내용. 번호 사이 세로 선은 CSS(.steps) 가 긋는다 */
function Step({ no, id, title, children }: { no: number; id: string; title: string; children: ReactNode }) {
  return (
    <li className={s.step} aria-labelledby={id}>
      <span className={s.no} aria-hidden="true">
        {no}
      </span>
      <h3 className={s.label} id={id}>
        {title}
      </h3>
      <div className={s.stepBody}>{children}</div>
    </li>
  );
}

/** 구분선 밑 끝 줄 — 왼쪽 한 줄, 오른쪽 동작(휴대폰은 아래로 폭 전체) */
function Foot({ line, children }: { line: string | null; children: ReactNode }) {
  return (
    <div className={s.foot}>
      {line ? <p className={s.footLine}>{line}</p> : null}
      <div className={s.footAct}>{children}</div>
    </div>
  );
}

/** 값 줄(확인 중 · 완료 · 링크 확인 필요) */
function Values({ items }: { items: ReadonlyArray<{ k: string; v: ReactNode } | null> }) {
  return (
    <dl className={s.kv}>
      {items.map((it) =>
        it ? (
          <div key={it.k}>
            <dt>{it.k}</dt>
            <dd>{it.v}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

function LinkValue({ handle }: { handle: string }) {
  return (
    <span className={s.linkVal}>
      <span className={s.url}>{linkText(handle)}</span>
      <CopyLink handle={handle} />
    </span>
  );
}

export function VerificationPanel({ state, rows, loginId }: Props) {
  const router = useRouter();
  const ids = useId();
  const panel = myVerificationPanel(state, rows);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [moving, setMoving] = useState(false);

  async function run(action: VerificationAction): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setNote(null);
    const r = await sendVerification(action);
    setBusy(false);
    if (r.kind === "failed") {
      if (r.status === 401) {
        router.push("/login");
        return false;
      }
      setNote({ tone: "error", text: r.message });
      // 다른 처리가 먼저 끝났거나(409·404) DB 는 처리했는데 응답만 실패했을 수 있다 — 지금 상태를 다시 읽는다
      router.refresh();
      return false;
    }
    setWithdrawing(false);
    setMoving(false);
    setNote(null);
    router.refresh();
    return true;
  }

  const notice = panelNoticeParts(state, panel);
  const lead = panel.stage === "idle" || panel.stage === "link_needed" || panel.stage === "rejected" || panel.stage === "locked";

  const form = (again: boolean) => (
    <RequestForm
      ids={ids}
      state={state}
      loginId={loginId}
      again={again}
      busy={busy}
      note={note}
      onClearNote={() => setNote(null)}
      onRequest={(channelUrl) => run({ action: "request", channelUrl })}
      onLoginExpired={() => router.push("/login")}
    />
  );

  const withdrawSheet = (
    <BottomSheet open={withdrawing} centered title="인증 요청을 취소할까요?" onClose={() => setWithdrawing(false)}>
      <p>취소한 요청은 복구할 수 없습니다. 취소 후에는 다른 사람도 이 채널로 채널 인증을 요청할 수 있습니다.</p>
      <div role="status" className={s.status}>{withdrawing ? <NoteLine note={note} /> : null}</div>
      <div className={s["sheet-btns"]}>
        <button className="btn btn--line" type="button" onClick={() => setWithdrawing(false)}>
          돌아가기
        </button>
        <button
          className="btn"
          type="button"
          aria-disabled={busy}
          onClick={() => (panel.live ? void run({ action: "withdraw", applicationId: panel.live.id }) : setWithdrawing(false))}
        >
          {busy ? "처리 중…" : "요청 취소"}
        </button>
      </div>
    </BottomSheet>
  );

  let body: ReactNode;
  if (panel.stage === "waiting" && panel.live) {
    // 확인 중 — 값만(진행 중 요청이 있어 다시 낼 수 없다, 9-5). 닉네임은 오른쪽 미리보기 카드가 보인다(9-4)
    body = (
      <>
        <Values
          items={[
            { k: "채널 주소", v: panel.live.channelUrl },
            panel.live.linkHandle ? { k: "내 팬꾹 링크", v: <LinkValue handle={panel.live.linkHandle} /> } : null,
          ]}
        />
        <Foot line={panel.mode === "verify" ? WAITING_VERIFY : WAITING_MOVE}>
          <button
            className="btn btn--line"
            type="button"
            onClick={() => {
              setNote(null);
              setWithdrawing(true);
            }}
          >
            요청 취소
          </button>
        </Foot>
        <div role="status" className={s.status}>{withdrawing ? null : <NoteLine note={note} />}</div>
      </>
    );
  } else if (panel.stage === "verified") {
    // 채널 인증 완료 — 지금 값은 접지 않는다(9-8). 「채널 변경」을 누르면 같은 1·2 가 열린다
    body = (
      <>
        <Values
          items={[
            state.channelUrl
              ? {
                  k: "채널 주소",
                  v: (
                    <a className={s.vlink} href={state.channelUrl} target="_blank" rel="noopener noreferrer">
                      {state.channelUrl}
                    </a>
                  ),
                }
              : null,
            state.verifiedAt ? { k: "인증한 날", v: formatDotDate(state.verifiedAt) } : null,
            state.nextRecheckAt ? { k: "다음 재확인", v: formatDotDate(state.nextRecheckAt) } : null,
          ]}
        />
        <div className={s.end}>
          <button className="btn btn--line" type="button" aria-expanded={moving} aria-controls={`${ids}-move`} onClick={() => setMoving((m) => !m)}>
            {moving ? "닫기" : "채널 변경"}
          </button>
        </div>
        {moving ? (
          <div className={s.move} id={`${ids}-move`}>
            <p className={s.lead}>{MOVE_LEAD}</p>
            {form(false)}
          </div>
        ) : null}
      </>
    );
  } else if (panel.stage === "recheck_missing") {
    // 링크 확인 필요(INV-V20) — 채널은 그대로라 2 자리에 지금 주소 값
    const grace = recheckNotice(state, new Date().toISOString());
    body = (
      <>
        <NoticeBox tone="warn" title={grace.head} reason={null} detail={grace.detail} />
        <ol className={s.steps}>
          {state.handle ? (
            <Step no={1} id={`${ids}-s1`} title="활동 채널에 팬꾹 링크 올리기">
              <LinkStep ids={ids} handle={state.handle} />
            </Step>
          ) : null}
          <Step no={state.handle ? 2 : 1} id={`${ids}-s2`} title="링크를 올린 활동 채널 주소">
            <Values items={[{ k: "활동 채널 주소", v: state.channelUrl ?? "-" }]} />
          </Step>
        </ol>
        {grace.requested ? (
          <Foot line={null}>
            <p className={s.ok}>{grace.requested}</p>
          </Foot>
        ) : (
          <Foot line={RECHECK_LINE}>
            <button className={`btn ${s.submitBtn}`} type="button" aria-disabled={busy} onClick={() => void run({ action: "recheck_request" })}>
              {busy ? "요청 중…" : "채널 인증 재요청"}
            </button>
          </Foot>
        )}
        <div role="status" className={s.status}>
          <NoteLine note={note} />
        </div>
      </>
    );
  } else {
    // 확인 전 · 링크 없음 · 반려 · 신청 마감 — 1 · 2 · 요청 줄
    body = (
      <>
        {panel.stage === "locked" ? (
          <div>
            <Link className="btn btn--line btn--sm" href="/support">
              1:1 문의
            </Link>
          </div>
        ) : null}
        {form(panel.stage === "rejected")}
      </>
    );
  }

  return (
    <div className={s.board}>
      {/* 사유 상자는 카드 머리 바로 아래(명세 creator-profile 「머리 아래 사유 상자」) — 안내 한 줄보다 먼저 */}
      {notice && lead ? (
        <NoticeBox tone="danger" title={notice.title} reason={notice.reason} detail={notice.detail} />
      ) : null}
      {lead ? <p className={s.lead}>{LEAD}</p> : null}
      {body}
      {withdrawSheet}
    </div>
  );
}

/** 번호 1 안쪽 — 내 팬꾹 링크 줄 · 올릴 곳 한 줄 · 여닫는 「예시」 */
function LinkStep({ ids, handle }: { ids: string; handle: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className={s.why}>
        <ShieldIcon className={s.whyIcon} />
        <span>
          <b>{WHY_HEAD}</b>
          {WHY_REST}
        </span>
      </p>
      <div className={s.mylink}>
        <span className={s.k}>내 팬꾹 링크</span>
        <span className={s.url}>{linkText(handle)}</span>
        <CopyLink handle={handle} />
      </div>
      <div className={s.placeRow}>
        <p className={s.place}>{PLACE_LINE}</p>
        {/* 2026-12-11 사용자 「예시보기 버튼이 잘 안 보인다」 — 밑줄 글자에서 테두리 작은 버튼 + 여닫음 꺾쇠로 */}
        <button className={`btn btn--line btn--sm ${s.exBtn}`} type="button" aria-expanded={open} aria-controls={open ? `${ids}-ex` : undefined} onClick={() => setOpen((o) => !o)}>
          {open ? "예시 닫기" : "예시 보기"}
          <svg data-icon="line" className={s.exChev} data-open={open ? "" : undefined} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>
      {open ? <LinkExample id={`${ids}-ex`} handle={handle} /> : null}
    </>
  );
}

/** 「예시」 상자 — 점선 + 「예시」 표시(16-3의 6)). 안쪽 두 칸은 상자 없이 얇은 구분선으로 나눈다(16-4의 2)).
 *  가상 채널(실존 인물 · 채널 없음)에 크리에이터 본인의 팬꾹 링크를 넣어 보인다 */
function LinkExample({ id, handle }: { id: string; handle: string }) {
  const link = linkText(handle);
  return (
    <figure className={s.example} id={id} aria-label="팬꾹 링크를 올린 예시">
      <span className={s.exTag}>예시</span>
      <div className={s.exShot} aria-hidden="true">
        <div className={s.exHead}>
          <span className={s.exAvatar} />
          <div className={s.exWho}>
            <b className={s.exName}>예시 크리에이터</b>
            <span>팔로워 120명 · 프로필 보기 ›</span>
            <span>함께 게임하고 이야기해요.</span>
            <div className={s.exRow}>
              <span className={s.exPill}>{link}</span>
              <span className={s.exCall}>
                <i>A</i>소개에 팬꾹 링크
              </span>
            </div>
          </div>
        </div>
        <div className={s.exTabs}>
          <span>홈</span>
          <span>동영상</span>
          <span>커뮤니티</span>
          <span className={s.exTabOn}>정보</span>
        </div>
        <div className={s.exInfo}>
          <b>정보</b>
          <div className={s.exRow}>
            <span className={s.exBox}>팬꾹</span>
            <span className={s.exCall}>
              <i>B</i>링크로 추가해도 돼요
            </span>
          </div>
        </div>
      </div>
      <figcaption className={s.exNote}>{EXAMPLE_NOTE}</figcaption>
    </figure>
  );
}

/** 제출할 때 판정하는 주소 오류(17-3의 4)) — 빈 칸 · 팬꾹 주소 · 받지 않는 플랫폼 · 꼴 틀림 */
function urlErrorOf(trimmed: string, platform: ChannelPlatform): string | null {
  if (trimmed === "") return EMPTY_URL;
  const parsed = parseChannelUrl(trimmed);
  if (parsed.ok) return null;
  if (isFankkukAddress(trimmed)) return CHANNEL_URL_MESSAGE.fankkuk;
  if (parsed.reason === "unsupported") return CHANNEL_URL_MESSAGE.unsupported;
  return `채널 주소 형식을 확인해 주세요. 예: ${exampleOf(platform)}`;
}

function exampleOf(platform: ChannelPlatform): string {
  return CHANNEL_URL_EXAMPLES.find((x) => x.platform === platform)?.example ?? "";
}

// 칩 순서는 채널 확인 안내의 예시 순서(치지직 먼저) — 목록 자체는 코드 값 CHANNEL_PLATFORMS
const CHIP_ORDER: readonly ChannelPlatform[] = [...CHANNEL_URL_EXAMPLES.map((x) => x.platform), ...CHANNEL_PLATFORMS.filter((p) => !CHANNEL_URL_EXAMPLES.some((x) => x.platform === p))];

// 1 팬꾹 링크(만들기 또는 올리기 안내) → 2 활동 채널 주소 → 요청 줄
function RequestForm({
  ids,
  state,
  loginId,
  again,
  busy,
  note,
  onClearNote,
  onRequest,
  onLoginExpired,
}: {
  ids: string;
  state: MyVerificationState;
  loginId: string | null;
  again: boolean;
  busy: boolean;
  note: Note;
  onClearNote: () => void;
  onRequest: (channelUrl: string) => Promise<boolean>;
  onLoginExpired: () => void;
}) {
  const [url, setUrl] = useState("");
  const [platform, setPlatform] = useState<ChannelPlatform>(CHIP_ORDER[0]!);
  const [submitted, setSubmitted] = useState(false);
  const trimmed = url.trim();

  if (state.handle === null) {
    // 링크가 없으면 1 자리에 링크 만들기만 — 2 와 요청 줄은 만든 뒤에(INV-V17)
    return (
      <ol className={s.steps}>
        <Step no={1} id={`${ids}-s1`} title="팬꾹 링크 만들기">
          <LinkMaker ids={ids} loginId={loginId} onLoginExpired={onLoginExpired} />
        </Step>
      </ol>
    );
  }
  const handle = state.handle;
  // 오류는 제출한 뒤부터 보인다. 한 번 보인 뒤에는 고치는 동안 다시 판정해 맞으면 지운다
  const urlError = submitted ? urlErrorOf(trimmed, platform) : null;

  return (
    <>
      <ol className={s.steps}>
        <Step no={1} id={`${ids}-s1`} title="활동 채널에 팬꾹 링크 올리기">
          <LinkStep ids={ids} handle={handle} />
        </Step>
        <Step no={2} id={`${ids}-s2`} title="링크를 올린 활동 채널 주소 알려 주기">
          <div className={s.fieldWrap}>
            <label htmlFor={`${ids}-url`} className={s.fieldLabel}>
              활동 채널 주소
            </label>
            <input
              className={s.field}
              id={`${ids}-url`}
              inputMode="url"
              autoComplete="url"
              placeholder={exampleOf(platform)}
              value={url}
              aria-describedby={urlError ? `${ids}-url-err` : undefined}
              aria-invalid={urlError !== null}
              onChange={(e) => {
                setUrl(e.target.value);
                // 맞는 주소를 넣으면 칩이 그 플랫폼으로 따라간다(칩은 예시 글자만 바꾼다)
                const p = parseChannelUrl(e.target.value.trim());
                if (p.ok) setPlatform(p.channel.platform);
                onClearNote();
              }}
            />
            <div className={s.chips} role="group" aria-label="주소 예시">
              <span className={s.chipsLabel}>주소 예시</span>
              {CHIP_ORDER.map((p) => (
                <button key={p} type="button" className={s.chip} aria-pressed={platform === p} onClick={() => setPlatform(p)}>
                  {CHANNEL_PLATFORM_LABEL[p]}
                </button>
              ))}
            </div>
            {urlError ? (
              <p className={s.msg} id={`${ids}-url-err`}>
                <span className={s.mark} aria-hidden="true">
                  !
                </span>
                {urlError}
              </p>
            ) : null}
          </div>
        </Step>
      </ol>
      <Foot line={REQUEST_LINE}>
        <button
          className={`btn ${s.submitBtn}`}
          type="button"
          aria-disabled={busy}
          onClick={() => {
            if (busy) return;
            setSubmitted(true);
            const parsed = parseChannelUrl(trimmed);
            if (trimmed === "" || !parsed.ok) return;
            void onRequest(parsed.channel.channelUrl).then((ok) => {
              if (ok) {
                setUrl("");
                setSubmitted(false);
              }
            });
          }}
        >
          {busy ? "요청 중…" : again ? "채널 인증 재요청" : "채널 인증 요청"}
        </button>
      </Foot>
      <div role="status" className={s.status}>
        <NoteLine note={note} />
      </div>
    </>
  );
}

// 1 팬꾹 링크 만들기 — 상세 설정의 링크 칸과 같은 저장 라우트(creator-link INV-E1~E4). 미리 확인은 signup INV-U14.
function LinkMaker({ ids, loginId, onLoginExpired }: { ids: string; loginId: string | null; onLoginExpired: () => void }) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [check, setCheck] = useState<AvailabilityState | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const watcher = useRef<ReturnType<typeof createAvailabilityWatcher> | null>(null);
  // 안내 한 줄·서버에 물을 값·「만들기」 켜짐은 모델이 정한다(빈 값·꼴 틀림·로그인 아이디와 같음은 묻지 않는다, 「쓸 수 있어요」일 때만 켜짐)
  const { value, line, ask, canMake } = linkMakerState({ draft, loginId, check });

  useEffect(() => {
    const w = createAvailabilityWatcher({ check: (v, signal) => checkNameAvailability("linkHandle", v, signal), onChange: setCheck });
    watcher.current = w;
    return () => {
      w.dispose();
      watcher.current = null;
    };
  }, []);

  useEffect(() => {
    watcher.current?.update(ask);
  }, [ask]);

  async function save() {
    if (saving) return;
    setSaving(true);
    const r = await saveLinkHandle(value);
    setSaving(false);
    setConfirming(false);
    if (r.kind === "login") {
      onLoginExpired();
      return;
    }
    if (r.kind === "failed") {
      setError(r.message);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <p className={s.desc}>외부에서 크리에이터님의 팬꾹으로 안내할 때 사용할 주소입니다.</p>
      <div className={s.vrow}>
        <div className={s.handle}>
          <span className={s.pre} aria-hidden="true">
            {LINK_HOST}/
          </span>
          <input
            id={`${ids}-link`}
            aria-label="팬꾹 링크 주소"
            value={draft}
            maxLength={HANDLE_MAX + 4}
            placeholder="haru"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={`${ids}-link-line ${ids}-link-hint`}
            aria-invalid={line?.tone === "bad" || error !== null}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
          />
        </div>
        {/* 링크 만들기는 무언가를 만드는 폼이라 제출 버튼을 채운다(design-prompt 9-10의 8) · 17절) — 이 상태에서는 요청 줄이 없어 채운 버튼이 하나다. 처리 중에만 끈다 */}
        <button
          className={`btn ${s.make}`}
          type="button"
          aria-disabled={saving}
          onClick={() => {
            if (saving) return;
            // 늘 켜 두고 누를 때 막힌 이유를 칸 아래에 보인다(design-prompt 17-3의 5)) — 안내 줄이 이미 이유를 말하면 그대로 둔다
            if (!canMake) {
              if (value === "") setError(LINK_EMPTY);
              else if (!line || line.tone !== "bad") setError(LINK_CHECKING);
              return;
            }
            setError(null);
            setConfirming(true);
          }}
        >
          만들기
        </button>
      </div>
      <div id={`${ids}-link-line`} role="status" className={s.hintwrap}>
        {error ? (
          <p className={s.msg}>
            <span className={s.mark} aria-hidden="true">
              !
            </span>
            {error}
          </p>
        ) : line ? (
          <p className={line.tone === "bad" ? s.msg : line.tone === "ok" ? s.okline : s.wait}>
            {line.tone === "bad" ? (
              <span className={s.mark} aria-hidden="true">
                !
              </span>
            ) : null}
            {line.message}
          </p>
        ) : null}
      </div>
      <p className={s.hint} id={`${ids}-link-hint`}>
        로그인 아이디와 다르게 정해 주세요. 만든 뒤 {HANDLE_LOCK_DAYS}일 동안은 변경할 수 없습니다.
      </p>

      <BottomSheet open={confirming} centered title={`${linkText(value || "…")}로 정할까요?`} onClose={() => setConfirming(false)}>
        <p>설정 후 {HANDLE_LOCK_DAYS}일 동안 변경할 수 없습니다.</p>
        <p className={s.hint}>공유하기 전 주소의 철자를 확인해 주세요.</p>
        <div className={s["sheet-btns"]}>
          <button className="btn btn--line" type="button" onClick={() => setConfirming(false)}>
            취소
          </button>
          <button className="btn" type="button" aria-disabled={saving} onClick={() => void save()}>
            {saving ? "저장 중…" : "정하기"}
          </button>
        </div>
      </BottomSheet>
    </>
  );
}
