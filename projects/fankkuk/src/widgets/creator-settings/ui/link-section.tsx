"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MyCreatorLink } from "@/entities/creator/api/creator-link-reads";
import { HANDLE_LOCK_DAYS, HANDLE_MAX, HANDLE_RETIRE_DAYS, isSameHandle, LINK_HOST, linkText, normalizeHandle } from "@/entities/creator/model/creator-handle";
import { creatorProfileTabHref } from "@/entities/session/model/home-path";
import { saveLinkHandle } from "@/entities/creator/api/link-handle-client";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import { CopyButton } from "@/shared/ui/copy-button";
import panel from "@/shared/ui/settings-panel.module.css";
import s from "./profile-sections.module.css";

// 선물 링크 (creator-link INV-E2~E4) — 2026-11-13 상세 설정에서 프로필 수정 「채널」 탭(채널 주소)으로 옮김(구역 그대로). 「주소와 설정」 프로필 카드 다음 — 같은 카드 언어(제목 줄·필드·저장 버튼·상태 문구).
// 공지 이미지는 같은 채널 탭의 다른 구역이다(2026-11-14 꾸미기 메뉴를 없애고 옮김 → 2026-12-03 세 탭, 링크 미리보기 이미지 고르기는 2026-12-06 v3 에서 없앰). 여기는 링크 주소만.
// 2026-12-06 v4(UX 명세 「v4」, design-rules 58절): 주소가 있으면 카드 안 한 줄 「링크 주소 · 주소 · 복사 · 변경」 — 「변경」을 누르면 지금 입력칸이 그 줄 아래 열린다.
// 바꿀 수 없는 기간이면 「변경」을 흐리게 두고 줄 아래 한 줄(남은 날, INV-E4). 주소가 없으면 입력칸이 처음부터 열려 있다.
// 링크용 아이디는 저장 전에 「정하면 30일 동안 바꿀 수 없어요」를 확인 창으로 보인다(스펙 「스스로 정한 것」). 저장 검사는 DB 가 다시 한다.

const COPIED = "링크 주소가 복사되었습니다.";
const COPY_FAILED = "주소를 복사하지 못했습니다. 주소를 선택해 직접 복사해 주세요.";

export function LinkSection({
  initial,
}: {
  initial: MyCreatorLink;
}) {
  const router = useRouter();
  const [handle, setHandle] = useState(initial.handle);
  const [draft, setDraft] = useState(initial.handle ?? "");
  const [lockedDays, setLockedDays] = useState(initial.lockedDays);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const locked = lockedDays > 0;
  // 주소가 없으면 입력칸이 늘 열려 있다. 있으면 「변경」으로 연다(잠긴 동안은 열 수 없다)
  const editorOpen = handle === null || (editing && !locked);

  const askSave = () => {
    setMsg(null);
    if (isSameHandle(draft, handle)) {
      setMsg({ ok: false, text: "현재 링크 주소와 같습니다." });
      return;
    }
    setConfirming(true);
  };

  const saveHandle = async () => {
    if (saving) return;
    setSaving(true);
    const r = await saveLinkHandle(draft);
    setSaving(false);
    setConfirming(false);
    if (r.kind === "login") {
      router.push(`/login?next=${encodeURIComponent(creatorProfileTabHref("channel"))}`);
      return;
    }
    if (r.kind === "failed") {
      setMsg({ ok: false, text: r.message });
      return;
    }
    setHandle(r.handle);
    setDraft(r.handle);
    setEditing(false);
    setLockedDays(HANDLE_LOCK_DAYS);
    setMsg({
      ok: true,
      text: `링크 주소가 ${linkText(r.handle)}로 설정되었습니다.`,
    });
    router.refresh();
  };

  return (
    // 카드 겉모양은 공용 settings-panel(58절) — 채널 탭의 다른 카드와 같은 모양·같은 제목 단계(h2)
    <section id="link" className={panel.card} aria-labelledby="link-h">
      <h2 className={panel.cardTitle} id="link-h">
        내 팬꾹 링크
      </h2>
      <div>
        {handle ? (
          <div className={panel.line}>
            <span className={panel.lineName} id="link-now-name">
              링크 주소
            </span>
            <span className={`${panel.lineVal} ${s.u}`}>{linkText(handle)}</span>
            <span className={panel.lineAct}>
              <CopyButton
                className="btn btn--text btn--sm"
                text={`https://${linkText(handle)}`}
                label="복사"
                ariaLabel="링크 주소 복사"
                copiedMessage={COPIED}
                failedMessage={COPY_FAILED}
                onMessage={(text) => setMsg({ ok: text === COPIED, text })}
              />
              <button
                className="btn btn--text btn--sm"
                type="button"
                aria-expanded={editorOpen}
                aria-controls={editorOpen ? "link-edit" : undefined}
                aria-describedby={locked ? "link-handle-hint" : "link-now-name"}
                aria-disabled={locked}
                onClick={
                  locked
                    ? undefined
                    : () => {
                        // 「닫기」는 고치던 값과 안내를 버린다 — 다시 열면 지금 주소부터(2026-12-06 code-reviewer)
                        if (editing) {
                          setDraft(handle ?? "");
                          setMsg(null);
                        }
                        setEditing(!editing);
                      }
                }
              >
                {editorOpen ? "닫기" : "변경"}
              </button>
            </span>
          </div>
        ) : null}
        {/* 잠긴 동안 — 줄 아래 한 줄로 남은 날(INV-E4) */}
        {handle && locked ? (
          <p className={`${panel.hint} ${s.after}`} id="link-handle-hint">
            {`링크 주소 변경까지 ${lockedDays}일 남았습니다.`}
          </p>
        ) : null}
        {editorOpen ? (
          // 2026-11-14 시안 settings-profile-20261113 — 앞부분 「fankkuk.com/」이 안에 붙은 주소 칸 + 옆 선 버튼(누르면 확인 창)
          <div className={s.edit} id="link-edit">
            <label className={panel.lab} htmlFor="link-handle">
              {handle ? "새 링크 주소" : "링크 주소"}
            </label>
            <div className={s.hrow}>
              <div className={s.handle}>
                <span aria-hidden="true">{LINK_HOST}/</span>
                <input
                  id="link-handle"
                  value={draft}
                  maxLength={HANDLE_MAX + 4}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-describedby="link-handle-hint link-msg"
                />
              </div>
              <button className="btn btn--line" type="button" aria-disabled={saving} onClick={askSave}>
                {handle ? "링크 주소 변경" : "링크 주소 등록"}
              </button>
            </div>
            <p className={panel.hint} id="link-handle-hint">
              내 팬꾹 링크: {LINK_HOST}/입력한주소
              <br />
              영문·숫자·밑줄(_) 3~{HANDLE_MAX}자 · 로그인 아이디와 다르게 설정
              <br />
              방송·SNS에 공개되는 주소입니다.
            </p>
          </div>
        ) : null}
        <p className={`${panel.msg} ${msg && !msg.ok ? panel.bad : panel.ok}`} role="status" id="link-msg">
          {msg?.text}
        </p>
        {/* 사진 안내 줄은 두지 않는다 — 배경 사진은 꾸미기 탭(2026-12-03 채널 탭에서 옮김), 프로필 사진은 프로필 탭. 2026-11-13 리뷰: 명세에 없는 설명 줄 */}
      </div>

      <BottomSheet open={confirming} centered={!handle} title={`${linkText(normalizeHandle(draft) || "…")} 로 정할까요?`} onClose={() => setConfirming(false)}>
        <p>설정 후 {HANDLE_LOCK_DAYS}일 동안 변경할 수 없습니다.</p>
        <p className={`t-meta ${s.sheetSub}`}>
          {handle ? `기존 주소(${linkText(handle)})로 접속하면 ${HANDLE_RETIRE_DAYS}일 동안 새 주소로 자동 연결됩니다.` : "공유하기 전 주소의 철자를 확인해 주세요."}
        </p>
        <div className={s.sheetBtns}>
          <button className="btn btn--line" type="button" onClick={() => setConfirming(false)}>
            취소
          </button>
          <button className="btn" type="button" aria-disabled={saving} onClick={() => void saveHandle()}>
            {saving ? "저장 중…" : "정하기"}
          </button>
        </div>
      </BottomSheet>
    </section>
  );
}
