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
// 공지 이미지는 같은 채널 탭의 다른 구역, 링크 미리보기 이미지는 꾸미기 탭이다(2026-11-14 꾸미기 메뉴를 없애고 옮김 → 2026-12-03 세 탭). 여기는 링크 주소만.
// 링크용 아이디는 저장 전에 「정하면 30일 동안 바꿀 수 없어요」를 확인 창으로 보인다(스펙 「스스로 정한 것」). 저장 검사는 DB 가 다시 한다.

export function LinkSection({
  initial,
  verified,
}: {
  initial: MyCreatorLink;
  /** 본인 확인을 마쳤는가 — 링크는 본인 확인 뒤에 열린다(INV-E5) */
  verified: boolean;
}) {
  const router = useRouter();
  const [handle, setHandle] = useState(initial.handle);
  const [draft, setDraft] = useState(initial.handle ?? "");
  const [lockedDays, setLockedDays] = useState(initial.lockedDays);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const locked = lockedDays > 0;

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
    setLockedDays(HANDLE_LOCK_DAYS);
    setMsg({
      ok: true,
      text: `링크 주소가 ${linkText(r.handle)}로 설정되었습니다.`,
    });
    router.refresh();
  };

  return (
    // 판 겉모양은 공용 settings-panel — 채널 탭의 다른 구역과 같은 판·같은 제목 단계(h2)
    <section id="link" className={panel.panel} aria-labelledby="link-h">
      <h2 className={panel.title} id="link-h">
        내 팬꾹 링크
      </h2>
      {/* 2026-11-14 시안 settings-profile-20261113 — 앞부분 「fankkuk.com/」이 안에 붙은 주소 칸 + 옆 선 버튼(누르면 확인 창), 아래 지금 주소 줄 + 복사 */}
      <div className={panel.sec}>
        <label className={panel.lab} htmlFor="link-handle">
          링크 주소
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
              disabled={locked}
              onChange={(e) => setDraft(e.target.value)}
              aria-describedby="link-handle-hint link-msg"
            />
          </div>
          {!locked ? (
            <button className="btn btn--line" type="button" aria-disabled={saving} onClick={askSave}>
              {handle ? "링크 주소 변경" : "링크 주소 등록"}
            </button>
          ) : null}
        </div>
        <p className={panel.hint} id="link-handle-hint">
          {locked ? (
            `링크 주소 변경까지 ${lockedDays}일 남았습니다.`
          ) : (
            <>
              내 팬꾹 링크: {LINK_HOST}/입력한주소
              <br />
              영문·숫자·밑줄(_) 3~{HANDLE_MAX}자 · 로그인 아이디와 다르게 설정
              <br />
              방송·SNS에 공개되는 주소입니다.
            </>
          )}
        </p>
        <p className={`${panel.msg} ${msg && !msg.ok ? panel.bad : panel.ok}`} role="status" id="link-msg">
          {msg?.text}
        </p>
        {handle ? (
          <div className={s.linkNow}>
            <p className={s.linkText}>
              <span className={s.u}>{linkText(handle)}</span>
              <span className={s.m}>{verified ? "이 주소로 내 팬꾹에 접속할 수 있습니다." : "채널 소유자 확인 후 이 주소로 내 팬꾹에 접속할 수 있습니다."}</span>
            </p>
            <CopyButton
              className="btn btn--line btn--sm"
              text={`https://${linkText(handle)}`}
              label="복사"
              ariaLabel="링크 주소 복사"
              copiedMessage="링크 주소가 복사되었습니다."
              failedMessage="주소를 복사하지 못했습니다. 주소를 선택해 직접 복사해 주세요."
            />
          </div>
        ) : null}
        {/* 사진 안내 줄은 두지 않는다 — 배경 사진은 꾸미기 탭(2026-12-03 채널 탭에서 옮김), 프로필 사진은 프로필 탭. 2026-11-13 리뷰: 명세에 없는 설명 줄 */}
      </div>

      <BottomSheet open={confirming} title={`${linkText(normalizeHandle(draft) || "…")} 로 정할까요?`} onClose={() => setConfirming(false)}>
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
