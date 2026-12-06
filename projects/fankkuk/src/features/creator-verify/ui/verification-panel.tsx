"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CHANNEL_PLATFORM_LABEL, CHANNEL_URL_EXAMPLES, CHANNEL_URL_MESSAGE, isFankkukAddress, parseChannelUrl } from "@/entities/creator/model/channel-url";
import { saveLinkHandle } from "@/entities/creator/api/link-handle-client";
import { HANDLE_LOCK_DAYS, HANDLE_MAX, LINK_HOST, linkText } from "@/entities/creator/model/creator-handle";
import {
  myVerificationPanel,
  PANEL_STAGE_TAG,
  panelNotice,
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
import { sendVerification } from "../api/send-verification";
import type { VerificationAction } from "../model/run-verification-action";
import s from "./verification-panel.module.css";

// 크리에이터 「본인 채널 인증」 (creator-verification INV-V4·V9·V10·V15·V17·V19·V20, UX 명세 signup.md 「2026-11-02 채널 확인」 상태표).
// 시안 docs/design/mockups/channel-link-verify-20261102/index.html · design-rules 42절. 가입 4단계(variant="signup", 카드 안)와
// 계정 설정 보안 묶음의 한 줄(variant="account")이 같은 부품을 쓴다 — 무엇이 보이는지는 같고 틀만 다르다.
// - 채널 인증 전: ① 팬꾹 링크(없으면 만들기 — 상세 설정과 같은 저장 라우트, 있으면 올리기 안내 + 복사 + 예시) → ② 채널 주소 → 「채널 인증 요청」.
//   링크가 없으면 ①만 보인다(②·요청은 링크를 만든 뒤). 「치지직으로 바로 확인」은 실제 연결이 생길 때까지 두지 않는다(서버 길은 그대로).
// - 요청 완료 · 반려(사유 값 한 줄) · 신청 마감 · 확인 완료(다음 재확인 날) · 링크 확인 필요(유예 끝 날 + 「채널 인증 재요청」).
// 남은 요청 횟수는 어디에도 보이지 않는다(INV-V15). 단계·뱃지·알림 문구는 entities 모델이 정하고 여기서는 그리기만 한다.
// 거부·허용은 서버와 DB 가 다시 판정하고, 처리 뒤에는 화면을 다시 읽는다.

// 「채널 이름」 줄 대신 「닉네임」 줄(state.name — 크리에이터 이름은 닉네임과 같다, creator-display-name INV-CN1·CN4). 이름은 대조하지 않는다(INV-V18).
type Variant = "signup" | "account";
type Note = { tone: "ok" | "error"; text: string } | null;

type Props = {
  variant: Variant;
  state: MyVerificationState;
  rows: readonly MyVerification[];
  /** 로그인 아이디 — 팬꾹 링크가 이것과 같으면 서버에 묻지 않고 「로그인 아이디와 다르게」(signup INV-U14 S14e). 모르면 null(저장 때 DB 가 거부한다) */
  loginId: string | null;
  /** account 줄의 이름(「본인 채널 인증」)을 판 제목으로 쓸 때 — 그 판의 제목 단계(h2)와 글자 모양. 없으면 지금처럼 줄 안 글자 */
  titleAs?: "h2";
  titleClassName?: string;
  /** 판 제목 h2 의 id — 바깥 판(section)이 aria-labelledby 로 이름을 읽는다 */
  titleId?: string;
  /** account 줄의 이름 · 상태 뱃지 줄을 그리지 않는다 — 바깥 접힌 줄이 제목과 지금 상태를 이미 보일 때(2026-12-06 프로필 수정 v3 채널 탭) */
  nameless?: boolean;
};

const TAG_CLASS: Record<PanelTagTone, string> = {
  state: s["tag-state"],
  wait: s["tag-wait"],
  rej: s["tag-rej"],
  off: s["tag-off"],
  ok: s["tag-ok"],
  warn: s["tag-wait"],
};

function StageTag({ panel, dot }: { panel: MyVerificationPanel; dot?: boolean }) {
  const tag = PANEL_STAGE_TAG[panel.stage];
  return <span className={`${s.tag} ${TAG_CLASS[tag.tone]} ${dot ? s["tag-dot"] : ""}`}>{tag.label}</span>;
}

/** 지금 상태 뱃지 하나 — 판 밖(접힌 줄의 지금 값)에서 같은 모양으로 보일 때 */
export function VerificationStageTag({ state, rows }: { state: MyVerificationState; rows: readonly MyVerification[] }) {
  return <StageTag panel={myVerificationPanel(state, rows)} dot />;
}

function CheckIcon() {
  return (
    <svg data-icon="line" width={20} height={20} viewBox="0 0 24 24" aria-hidden="true" className={s["sent-mark"]}>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <p className={s.err} role="alert">
      <span className={s.mark} aria-hidden="true">
        !
      </span>
      <span>{children}</span>
    </p>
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

/** text — 밑줄 글자 버튼(프로필 수정 v4 채널 탭, design-rules 58절 「복사는 밑줄 글자」). 아니면 테두리 버튼(가입·옛 판) */
function CopyLink({ handle, text = false }: { handle: string; text?: boolean }) {
  return (
    <span className={s.copy}>
      <CopyButton
        className={text ? "btn btn--text btn--sm" : "btn btn--line btn--sm"}
        text={`https://${linkText(handle)}`}
        label="복사"
        ariaLabel="팬꾹 링크 복사"
        copiedMessage="팬꾹 링크가 복사되었습니다."
        failedMessage="링크를 복사하지 못했습니다. 주소를 선택해 직접 복사해 주세요."
      />
    </span>
  );
}

// 인증 전에는 선물을 받을 수 없다(creator-verification INV-V22, 2026-12-04 오후) — 확인 전·반려 안내와 확인 중(첫 인증) 안내가 그 조건을 말한다.
// 「지금 할 일」 보안 줄의 보조 줄(CHANNEL_VERIFY_LINE)과 같은 말. 채널 변경(move) 확인 중은 그 칸 위 안내가 이미 말한다
// 2026-12-05 채널 확인 안내 전달 문서의 두 줄 + 선물 조건 한 줄(INV-V22 — 확인 전 안내가 그 조건을 말한다, 빼지 않는다)
const LEAD: readonly string[] = [
  "주로 활동하는 채널 한 곳에 팬꾹 링크를 올려 주세요.",
  "링크를 올린 채널 주소를 보내 주시면 운영자가 확인합니다.",
  "인증을 마쳐야 선물을 받을 수 있습니다.",
];
function Lead() {
  return (
    <p className={s.lead}>
      {LEAD.map((line, i) => (
        <span key={line}>
          {i > 0 ? <br /> : null}
          {line}
        </span>
      ))}
    </p>
  );
}
// 링크 등록 예시 그림 — 가상 채널(실존 인물·채널 없음). 원본 비율 그대로(1983×793), 확대 보기도 같은 그림
const EXAMPLE_IMG = "/img/channel-link-example.webp";
const EXAMPLE_ALT = "채널 소개 또는 정보의 링크 중 한 곳에 팬꾹 링크를 등록한 예시";
const WAITING_VERIFY = "운영자가 채널을 확인하면 채널 인증이 완료되고, 그때부터 선물을 받을 수 있습니다.";

export function VerificationPanel({ variant, state, rows, loginId, titleAs, titleClassName, titleId, nameless = false }: Props) {
  const router = useRouter();
  const ids = useId();
  const panel = myVerificationPanel(state, rows);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [moving, setMoving] = useState(false);

  async function run(action: VerificationAction, okText: string | null): Promise<boolean> {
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
    setNote(okText ? { tone: "ok", text: okText } : null);
    router.refresh();
    return true;
  }

  const notice = panelNotice(state, panel);
  // 맨 앞 안내 문장은 확인 전 상태에만(signup.md 「맨 앞 안내 문장은 확인 전 상태(idle·rejected)에만」)
  const lead = panel.stage === "idle" || panel.stage === "link_needed" || panel.stage === "rejected";

  const requestForm = (again: boolean) => (
    <RequestForm
      ids={ids}
      state={state}
      loginId={loginId}
      again={again}
      compact={nameless}
      busy={busy}
      note={note}
      onClearNote={() => setNote(null)}
      onRequest={(channelUrl) => run({ action: "request", channelUrl }, null)}
      onLoginExpired={() => router.push("/login")}
    />
  );

  const sent =
    panel.live !== null ? (
      <>
        <div className={`${s.step} ${s.tight}`}>
          <p className={s.sent}>
            <CheckIcon />
            채널 인증 요청을 보냈습니다
          </p>
          <p className={s.sub16}>{panel.mode === "verify" ? WAITING_VERIFY : "운영자가 채널을 확인하면 채널 인증이 완료됩니다."}</p>
        </div>
        <dl className={s.kv}>
          <div>
            <dt>닉네임</dt>
            <dd>{state.name}</dd>
          </div>
          <div>
            <dt>채널 주소</dt>
            <dd>{panel.live.channelUrl}</dd>
          </div>
          {panel.live.linkHandle ? (
            <div>
              <dt>팬꾹 링크</dt>
              <dd>{linkText(panel.live.linkHandle)}</dd>
            </div>
          ) : null}
        </dl>
        <div className={s.end}>
          <button
            className="btn btn--line btn--sm"
            type="button"
            onClick={() => {
              setNote(null);
              setWithdrawing(true);
            }}
          >
            요청 취소
          </button>
        </div>
        <div role="status" className={s.status}>{withdrawing ? null : <NoteLine note={note} />}</div>
      </>
    ) : null;

  // 닉네임 상자 — 프로필 수정 v4 채널 탭(nameless)에서는 뺀다: 같은 화면 오른쪽 미리보기 카드가 이름을 이미 보이고, 시안 profile-edit-v4 의 판에도 없다.
  // 요청을 보낸 뒤의 기록(닉네임 · 채널 주소 · 팬꾹 링크)은 그대로 둔다
  const nameBox = nameless ? null : (
    <div className={s.name}>
      <span className={s.k}>닉네임</span>
      <strong>{state.name}</strong>
    </div>
  );

  // 신청 마감 — 한도는 채널마다 따로다(INV-V15 S15d). 이 채널로는 막혔다는 상자 + 1:1 문의를 두고, 다른 채널 주소로 낼 수 있게 ①②를 그대로 둔다.
  // 같은 채널을 다시 넣으면 DB 가 거부하고 그 문구가 요청 버튼 아래에 뜬다.
  const locked = (
    <div className={s.body}>
      <div className={s.step}>
        {notice ? <ErrorBox>{notice}</ErrorBox> : null}
        <div>
          <Link className="btn btn--line" href="/support">
            1:1 문의
          </Link>
        </div>
      </div>
      {nameBox}
      {requestForm(false)}
    </div>
  );

  const grace = recheckNotice(state, new Date().toISOString());
  const recheck = (
    <>
      <p className={s.v}>{grace.text}</p>
      {state.handle ? (
        <div className={s.lkrow}>
          <span className={s.lkurl}>{linkText(state.handle)}</span>
          <CopyLink handle={state.handle} />
        </div>
      ) : null}
      {grace.requested ? (
        <p className={s.ok}>{grace.requested}</p>
      ) : (
        <div>
          <button className="btn" type="button" aria-disabled={busy} onClick={() => void run({ action: "recheck_request" }, null)}>
            {busy ? "요청 중…" : "채널 인증 재요청"}
          </button>
        </div>
      )}
      <div role="status" className={s.status}>
        <NoteLine note={note} />
      </div>
    </>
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
          onClick={() => (panel.live ? void run({ action: "withdraw", applicationId: panel.live.id }, null) : setWithdrawing(false))}
        >
          {busy ? "처리 중…" : "요청 취소"}
        </button>
      </div>
    </BottomSheet>
  );

  // 확인 전·반려 공통 본문(① ② 요청). 계정 설정의 채널 변경도 같은 본문이다
  const beforeBody = (again: boolean) => (
    <div className={s.body}>
      {notice ? <ErrorBox>{notice}</ErrorBox> : null}
      {nameBox}
      {requestForm(again)}
    </div>
  );

  if (variant === "signup") {
    return (
      <section className={s.panel} aria-labelledby={`${ids}-h`}>
        <div className={`${s.head} ${lead ? s["has-lead"] : ""}`}>
          <h2 id={`${ids}-h`}>본인 채널 인증</h2>
          <StageTag panel={panel} />
        </div>
        {lead ? <Lead /> : null}
        {panel.stage === "waiting" ? (
          <div className={s.body}>{sent}</div>
        ) : panel.stage === "locked" ? (
          locked
        ) : panel.stage === "verified" ? (
          <div className={s.body}>
            <div className={`${s.step} ${s.tight}`}>
              <p className={s.sent}>
                <CheckIcon />
                채널 인증이 완료되었습니다{state.verifiedAt ? ` · ${formatDotDate(state.verifiedAt)}` : ""}
              </p>
            </div>
            <dl className={s.kv}>
              <div>
                <dt>닉네임</dt>
                <dd>{state.name}</dd>
              </div>
              {state.channelUrl ? (
                <div>
                  <dt>채널 주소</dt>
                  <dd>{state.channelUrl}</dd>
                </div>
              ) : null}
              {state.nextRecheckAt ? (
                <div>
                  <dt>다음 재확인</dt>
                  <dd>{formatDotDate(state.nextRecheckAt)}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        ) : panel.stage === "recheck_missing" ? (
          <div className={s.body}>{recheck}</div>
        ) : (
          beforeBody(panel.stage === "rejected")
        )}
        {withdrawSheet}
      </section>
    );
  }

  // 계정 설정 — 보안 묶음의 한 줄(시안 #acct-verified·#acct-recheck). 확인 전 상태는 줄 아래에 같은 ① ② 본문이 늘 펼쳐져 있다
  const verified = panel.stage === "verified";
  // 이름이 판 제목(h2)이면 감싸는 칸은 p·span 이 될 수 없다 — div. 아니면 옮기기 전 그대로(p · span)
  const Txt = titleAs === "h2" ? "div" : "p";
  const Kl = titleAs === "h2" ? "div" : "span";
  // 프로필 수정 v4 채널 탭(nameless) — 판 제목 · 뱃지는 바깥 판이 그린다. 인증 전에는 이 줄에 그릴 것이 없어 줄을 빼고, 판 안쪽은 시안 .verify-box 꼴(s.v4)
  const emptyRow = nameless && !verified;
  return (
    <div className={nameless ? `${s.acct} ${s.v4}` : s.acct}>
      {emptyRow ? null : (
      <div className={s.row}>
        {/* 이름이 판 제목(h2)이면 감싸는 칸은 p 가 될 수 없다 — div */}
        <Txt className={s.txt}>
          {nameless ? null : (
          <Kl className={s.kl}>
            {titleAs === "h2" ? (
              <h2 className={titleClassName} id={titleId ?? `${ids}-h`}>
                본인 채널 인증
              </h2>
            ) : (
              <span className={s.k16} id={`${ids}-h`}>
                본인 채널 인증
              </span>
            )}
            <StageTag panel={panel} dot />
          </Kl>
          )}
          {verified ? (
            <>
              <span className={`${s.v} ${s.strong}`}>
                채널 인증이 완료되었습니다{state.verifiedAt ? ` · ${formatDotDate(state.verifiedAt)}` : ""}
              </span>
              {state.channelUrl ? (
                <a className={s.vlink} href={state.channelUrl} target="_blank" rel="noopener noreferrer">
                  {state.channelUrl}
                </a>
              ) : null}
              {state.nextRecheckAt ? <span className={s.small}>다음 재확인 {formatDotDate(state.nextRecheckAt)}</span> : null}
            </>
          ) : null}
        </Txt>
        {verified ? (
          <div className={s.act}>
            <button className="btn btn--line btn--sm" type="button" aria-expanded={moving} aria-controls={`${ids}-move`} onClick={() => setMoving((m) => !m)}>
              채널 변경
            </button>
          </div>
        ) : null}
      </div>
      )}
      {verified ? (
        moving ? (
          <div className={s["acct-body"]} id={`${ids}-move`}>
            <p className={s.lead}>새 채널로 본인 채널 인증을 다시 받아야 합니다. 확인 중에는 기존 채널로 표시되며 새 선물을 받을 수 없습니다.</p>
            {beforeBody(false)}
          </div>
        ) : null
      ) : (
        <div className={s["acct-body"]}>
          {panel.stage === "waiting" ? (
            <div className={s.body}>{sent}</div>
          ) : panel.stage === "locked" ? (
            locked
          ) : panel.stage === "recheck_missing" ? (
            <div className={s.recheck}>{recheck}</div>
          ) : (
            <>
              {lead ? nameless ? <p className={s.leadOne}>{LEAD[LEAD.length - 1]}</p> : <Lead /> : null}
              {beforeBody(panel.stage === "rejected")}
            </>
          )}
        </div>
      )}
      {withdrawSheet}
    </div>
  );
}

// ① 팬꾹 링크(만들기 또는 올리기 안내) → ② 채널 주소 → 요청
function RequestForm({
  ids,
  state,
  loginId,
  again,
  compact,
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
  /** 프로필 수정 v4 채널 탭 — 복사는 밑줄 글자 버튼 */
  compact: boolean;
  busy: boolean;
  note: Note;
  onClearNote: () => void;
  onRequest: (channelUrl: string) => Promise<boolean>;
  onLoginExpired: () => void;
}) {
  const [url, setUrl] = useState("");
  const [touched, setTouched] = useState(false);
  const [zoom, setZoom] = useState(false);
  const trimmed = url.trim();
  const parsed = trimmed === "" ? null : parseChannelUrl(trimmed);

  if (state.handle === null) return <LinkMaker ids={ids} loginId={loginId} onLoginExpired={onLoginExpired} />;
  const handle = state.handle;

  // 오류는 칸을 한 번 떠난 뒤부터 보인다 — 처음 들어온 빈 칸·입력하는 중간에는 숨기고, 한 번 보인 뒤에는 고치는 동안 다시 판별해 맞으면 지운다
  // (2026-12-05 채널 확인 안내 전달 문서의 「제안 동작」). 팬꾹 주소면 전용 문구, 아니면 기존 문구(받지 않는 플랫폼·꼴 틀림)
  const urlError: string | null =
    parsed === null || parsed.ok ? null : isFankkukAddress(trimmed) ? CHANNEL_URL_MESSAGE.fankkuk : CHANNEL_URL_MESSAGE[parsed.reason];
  const showError = touched && urlError !== null;

  return (
    <>
      {/* 1 — 팬꾹 링크 올리기: 내 링크 한 줄 + 대표 예시 그림 하나(플랫폼별로 나누지 않는다) */}
      <section className={s.step} aria-labelledby={`${ids}-s1`}>
        <h3 className={s.label} id={`${ids}-s1`}>
          <span className={s.no} aria-hidden="true">
            1
          </span>
          <span>활동 채널에 팬꾹 링크 올리기</span>
        </h3>
        <div className={s.stepBody}>
          <div className={s.mylink}>
            <span className={s.k}>내 팬꾹 링크</span>
            <span className={s.url}>{linkText(handle)}</span>
            <CopyLink handle={handle} text={compact} />
          </div>
          <div className={s.exHead}>
            <p className={s.exTitle}>링크 등록 예시</p>
            <div className={s.exRow}>
              <p className={s.exText}>채널 소개나 프로필의 링크에 팬꾹 링크를 올려 주세요.</p>
              <button className={s.textBtn} type="button" onClick={() => setZoom(true)}>
                예시 크게 보기
              </button>
            </div>
          </div>
          <figure className={s.figure}>
            <img className={s.exImg} src={EXAMPLE_IMG} alt={EXAMPLE_ALT} width={1983} height={793} loading="lazy" decoding="async" />
            <figcaption className={s.cap}>
              <span className={s.capMain}>한 곳에만 올리셔도 됩니다.</span>
              <span className={s.capSub}>이해를 돕기 위한 가상 채널 예시입니다.</span>
            </figcaption>
          </figure>
        </div>
      </section>
      {/* 2 — 링크를 올린 채널 주소 */}
      <section className={s.step} aria-labelledby={`${ids}-s2`}>
        <h3 className={s.label} id={`${ids}-s2`}>
          <span className={s.no} aria-hidden="true">
            2
          </span>
          <span>링크를 올린 채널 주소 입력하기</span>
        </h3>
        <div className={s.stepBody}>
          <div className={s.fieldWrap}>
            <label htmlFor={`${ids}-url`} className={s.fieldLabel}>
              활동 채널 주소
            </label>
            <input
              className={s.field}
              id={`${ids}-url`}
              inputMode="url"
              autoComplete="url"
              placeholder="https://chzzk.naver.com/채널ID"
              value={url}
              aria-describedby={showError ? `${ids}-url-err ${ids}-url-ex` : `${ids}-url-ex`}
              aria-invalid={showError}
              onBlur={() => {
                if (trimmed !== "") setTouched(true);
              }}
              onChange={(e) => {
                setUrl(e.target.value);
                // 칸을 비우면 처음처럼 — 새 주소를 치는 중간에는 오류를 숨긴다(다음에 칸을 떠날 때 다시 판별)
                if (e.target.value.trim() === "") setTouched(false);
                onClearNote();
              }}
            />
            {showError ? (
              <p className={s.msg} id={`${ids}-url-err`}>
                <span className={s.mark} aria-hidden="true">
                  !
                </span>
                {urlError}
              </p>
            ) : null}
          </div>
          <div className={s.exList} id={`${ids}-url-ex`}>
            <p className={s.exTitle}>채널 주소 예시</p>
            <dl className={s.examples}>
              {CHANNEL_URL_EXAMPLES.map((x) => (
                <div key={x.example}>
                  <dt className={s.pl}>{CHANNEL_PLATFORM_LABEL[x.platform]}</dt>
                  <dd className={s.u}>{x.example}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
      {/* 3 — 진행 과정 안내(완료 표시가 아니다). 승인 여부는 운영자 처리 결과로만 보인다 */}
      <section className={s.step} aria-labelledby={`${ids}-s3`}>
        <h3 className={s.label} id={`${ids}-s3`}>
          <span className={s.no} aria-hidden="true">
            3
          </span>
          <span>팬꾹 확인 및 승인</span>
        </h3>
        <p className={`${s.stepBody} ${s.stepText}`}>팬꾹이 채널에 올린 링크를 확인한 뒤, 본인 채널로 승인해요.</p>
      </section>
      <div className={s.submit}>
        <button
          className={`btn ${s.block}`}
          type="button"
          aria-disabled={busy || !parsed?.ok}
          onClick={() => {
            if (busy) return;
            if (!parsed?.ok) {
              // 막힌 버튼을 누르면 숨겨 둔 오류를 보여 준다(빈 칸이면 보일 오류가 없다)
              if (trimmed !== "") setTouched(true);
              return;
            }
            void onRequest(parsed.channel.channelUrl).then((ok) => {
              if (ok) {
                setUrl("");
                setTouched(false);
              }
            });
          }}
        >
          {busy ? "요청 중…" : again ? "채널 인증 재요청" : "채널 인증 요청"}
        </button>
        <div role="status" className={s.status}>
          <NoteLine note={note} />
        </div>
      </div>
      <BottomSheet open={zoom} wide title="링크 등록 예시" onClose={() => setZoom(false)}>
        <div className={s.zoomScroll} tabIndex={0} role="region" aria-label="확대한 예시 그림">
          <img className={s.zoomImg} src={EXAMPLE_IMG} alt={EXAMPLE_ALT} width={1983} height={793} />
        </div>
        <p className={s.capSub}>한 곳에만 올리셔도 됩니다. 이해를 돕기 위한 가상 채널 예시입니다.</p>
      </BottomSheet>
    </>
  );
}

// ① 팬꾹 링크 만들기 — 상세 설정의 링크 칸과 같은 저장 라우트(creator-link INV-E1~E4). 미리 확인은 signup INV-U14.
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
    <div className={s.step}>
      <label htmlFor={`${ids}-link`} className={s.label}>
        <span className={s.no} aria-hidden="true">
          1
        </span>
        <span>팬꾹 링크를 만들어 주세요</span>
      </label>
      <p className={s.desc}>외부에서 크리에이터님의 팬꾹으로 안내할 때 사용할 주소입니다.</p>
      <div className={s.vrow}>
        <div className={s.handle}>
          <span className={s.pre} aria-hidden="true">
            {LINK_HOST}/
          </span>
          <input
            id={`${ids}-link`}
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
        <button
          className={`btn ${s.make}`}
          type="button"
          aria-disabled={!canMake || saving}
          onClick={() => {
            if (!canMake || saving) return;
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
    </div>
  );
}
