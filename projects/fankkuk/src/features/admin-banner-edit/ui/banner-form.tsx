"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BANNER_FRAME,
  BANNER_SLOT_LABEL,
  BANNER_SLOTS,
  type BannerSlot,
} from "@/entities/banner/model/banner";
import { bannerKoreaToday } from "@/entities/banner/model/banner-rules";
import { BannerPicture } from "@/entities/banner/ui/banner-picture";
import { isStaleFailure } from "@/shared/lib/http/post-json-client";
import a from "@/shared/ui/admin.module.css";
import { useFormDraft } from "@/shared/lib/form-draft/use-form-draft";
import { sendBanner } from "../api/banner-client";
import {
  BANNER_IMAGE_ACCEPT,
  bannerImageHint,
  bannerImagePickProblem,
  BANNER_IMAGE_MESSAGE,
} from "../model/banner-image";
import { bannerInputProblem } from "../model/banner-input";
import { RemoveBannerButton } from "./remove-banner-button";
import f from "./banner-form.module.css";

// 배너 올리기·고치기 양식 (docs/specs/banners.md INV-Y3·Y4·Y6·Y7·Y11, 2026-12-08 그림 배너로 고침).
// 자리(만들 때만 — 큰 배너·옆 세로 배너) · 그림(PNG·JPG, 5MB, 자리 비율) · 그림 속 글자(필수, 1~200자) · 누르면 가는 곳 · 「크리에이터 광고」 표시 · 시작/끝(비우면 계속) · 미리보기 · 올리기.
// 제목·설명 칸은 없다. 글은 「그림 속 글자」 한 칸 — 그림 안 글을 옮겨 적고, 화면에는 그림의 대체 글로만 쓴다(INV-Y6). 고칠 때 자리는 바꾸지 않는다(INV-Y11) — 이름만 보여 준다.
// 미리보기는 그림 그대로 + 광고면 왼쪽 위 「광고」 꼬리표 — 공개 화면과 같은 배너 그림 부품(BannerPicture)이 그린다(INV-Y7).
// 그림 비율은 서버가 열어 보고 판정한다(화면은 미리 알려 주지 않는다 — 고른 파일의 크기를 브라우저가 다르게 읽을 수 있어서).
// 고칠 때는 그림을 고르지 않으면 지금 그림 그대로다. 부르는 쪽은 editing 이 바뀔 때 key 를 바꿔 칸을 새로 채운다.

export type BannerDraft = {
  id: string;
  slot: BannerSlot;
  /** INV-Y6: 그림 속 글자 */
  altText: string;
  link: string;
  isAd: boolean;
  startsOn: string;
  endsOn: string | null;
  imageUrl: string | null;
  /** 운영자 화면에서 부르는 이름 — 「큰 배너 2번」 */
  label: string;
};

type Props = {
  editing: BannerDraft | null;
  /** 새 배너의 처음 자리 */
  initialSlot?: BannerSlot;
  onStopEditing: () => void;
  onSubmitStart: () => void;
  onSaved: (text: string) => void;
};

export function BannerForm({
  editing,
  initialSlot = "main",
  onStopEditing,
  onSubmitStart,
  onSaved,
}: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [slot, setSlot] = useState<BannerSlot>(editing?.slot ?? initialSlot);
  const [altText, setAltText] = useState(editing?.altText ?? "");
  const [link, setLink] = useState(editing?.link ?? "");
  const [isAd, setIsAd] = useState(editing?.isAd ?? false);
  const [startsOn, setStartsOn] = useState(editing?.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(editing?.endsOn ?? "");
  // 기간 켜기/끄기(2026-12-09 사용자 「사이트가 올리는 이미지는 기간 제한이 없을 수도 있다. 기간 설정 on/off」).
  // 끄면 날짜 칸을 숨기고 「오늘부터 내릴 때까지」로 저장한다(시작 = 오늘, 끝 = 비움 — INV-Y2 규칙 그대로, DB 는 그대로).
  // 새 배너는 꺼진 채로 시작(사이트 그림이 기본), 고칠 때는 끝 날짜가 있거나 아직 시작 전이면 켜진 채로 연다
  const [periodOn, setPeriodOn] = useState(
    editing
      ? editing.endsOn !== null ||
          editing.startsOn > bannerKoreaToday(new Date())
      : false,
  );
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    field: string | null;
  } | null>(null);
  // 쓰던 내용 임시 저장(session-login INV-L20) — 새 배너와 고치는 배너마다 따로. 그림은 저장하지 않는다
  const formRef = useRef<HTMLFormElement>(null);
  const { clear } = useFormDraft(
    formRef,
    `admin-banner-form:${editing?.id ?? "new"}`,
    { baseline: editing ? JSON.stringify(editing) : undefined },
  );

  // 고른 그림의 미리보기 주소 — 바꾸거나 양식이 사라지면 놓아준다
  useEffect(() => {
    if (!file) {
      setFileUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const frame = BANNER_FRAME[slot];
  const previewUrl = fileUrl ?? editing?.imageUrl ?? null;

  function pick(next: File | null) {
    setMessage(null);
    if (!next) return;
    const problem = bannerImagePickProblem(next);
    if (problem) {
      setMessage({ text: problem, field: "image" });
      return;
    }
    setFile(next);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    onSubmitStart();
    const today = bannerKoreaToday(new Date());
    // 기간을 끄면 시작 = 오늘(이미 걸려 있던 배너를 고칠 때는 원래 시작일 그대로), 끝 = 비움
    const start = periodOn
      ? startsOn
      : editing && editing.startsOn <= today
        ? editing.startsOn
        : today;
    const end = periodOn && endsOn !== "" ? endsOn : null;
    const input = {
      id: editing?.id ?? null,
      slot: editing ? null : slot,
      altText,
      link,
      isAd,
      startsOn: start,
      endsOn: end,
    };
    const problem = bannerInputProblem({
      altText: altText.trim(),
      link: link.trim() === "" ? null : link.trim(),
      startsOn: start,
      endsOn: end,
    });
    if (problem) {
      setMessage({ text: problem.message, field: problem.field });
      return;
    }
    if (!editing && !file) {
      setMessage({ text: BANNER_IMAGE_MESSAGE.empty, field: "image" });
      return;
    }
    setBusy(true);
    setMessage(null);
    const outcome = await sendBanner(input, file);
    setBusy(false);
    if (outcome.kind === "failed") {
      setMessage({ text: outcome.message, field: outcome.field });
      if (isStaleFailure(outcome)) router.refresh();
      return;
    }
    clear();
    setAltText("");
    setLink("");
    setIsAd(false);
    setStartsOn("");
    setEndsOn("");
    setPeriodOn(false);
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
    onSaved(editing ? "고친 배너를 올렸어요." : "배너를 올렸어요.");
    router.refresh(); // 목록을 다시 읽는다
    if (editing) onStopEditing();
  }

  const bad = (field: string) => message?.field === field;
  const describe = (id: string, field: string) =>
    bad(field) ? `${id} banner-form-error` : id;

  return (
    <form
      ref={formRef}
      className={a.stack}
      style={{ gap: 12 }}
      onSubmit={submit}
      noValidate
    >
      {editing ? (
        <div className={a.field}>
          <span className={a.fieldLabel}>자리</span>
          <span data-banner-form-slot="">
            {BANNER_SLOT_LABEL[editing.slot]}
          </span>
        </div>
      ) : (
        <fieldset
          className={a.field}
          style={{ border: 0, padding: 0, margin: 0 }}
          aria-describedby={bad("slot") ? "banner-form-error" : undefined}
        >
          <legend className={a.fieldLabel}>자리</legend>
          <div className={a.btnRow} style={{ gap: 16 }}>
            {BANNER_SLOTS.map((s) => (
              <label key={s} className={a.check}>
                <input
                  type="radio"
                  name="banner-slot"
                  value={s}
                  checked={slot === s}
                  onChange={() => {
                    setSlot(s);
                    setMessage(null);
                  }}
                />
                {BANNER_SLOT_LABEL[s]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className={a.field}>
        <span className={a.fieldLabel} id="banner-image-label">
          그림
        </span>
        <div className={a.btnRow} style={{ gap: 12 }}>
          <button
            type="button"
            className={`${a.btn} ${a.btnSm} ${a.btnLine}`}
            onClick={() => fileRef.current?.click()}
            aria-describedby={describe("banner-image-hint", "image")}
            aria-invalid={bad("image")}
          >
            그림 고르기
          </button>
          <span className={a.faint} id="banner-image-hint">
            {bannerImageHint(slot)}
          </span>
        </div>
        <input
          ref={fileRef}
          id="banner-image"
          type="file"
          accept={BANNER_IMAGE_ACCEPT}
          hidden
          aria-labelledby="banner-image-label"
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
        />
      </div>
      <div className={a.field}>
        <label htmlFor="banner-alt">그림 속 글자</label>
        <textarea
          id="banner-alt"
          className={a.textarea}
          rows={3}
          autoComplete="off"
          aria-describedby={describe("banner-alt-hint", "altText")}
          aria-invalid={bad("altText")}
          value={altText}
          onChange={(e) => {
            setAltText(e.target.value);
            setMessage(null);
          }}
        />
        <span className={a.faint} id="banner-alt-hint">
          그림 안에 적힌 글을 그대로 적어 주세요. 화면 읽기 프로그램이 읽어
          줍니다.
        </span>
      </div>
      <div className={a.field}>
        <label htmlFor="banner-link">누르면 가는 곳 (선택)</label>
        <input
          id="banner-link"
          className={a.input}
          autoComplete="off"
          inputMode="url"
          aria-describedby={describe("banner-link-hint", "link")}
          aria-invalid={bad("link")}
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setMessage(null);
          }}
        />
        <span className={a.faint} id="banner-link-hint">
          비우면 누를 수 없는 그림으로 올라가요. 팬꾹 주소(/로 시작) 또는 https
          주소, 바깥 주소는 새 탭으로 열려요.
        </span>
      </div>
      <label className={a.check}>
        <input
          id="banner-ad"
          type="checkbox"
          checked={isAd}
          onChange={(e) => setIsAd(e.target.checked)}
        />{" "}
        크리에이터 광고 — 그림 왼쪽 위에 「광고」 표시
      </label>
      <label className={a.check}>
        <input
          id="banner-period"
          type="checkbox"
          checked={periodOn}
          onChange={(e) => {
            setPeriodOn(e.target.checked);
            setMessage(null);
          }}
        />{" "}
        기간 정하기
      </label>
      {periodOn ? (
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
          data-banner-period=""
        >
          <div className={a.field}>
            <label htmlFor="banner-starts">시작</label>
            <input
              id="banner-starts"
              type="date"
              className={a.input}
              aria-invalid={bad("startsOn")}
              aria-describedby={
                bad("startsOn") ? "banner-form-error" : undefined
              }
              value={startsOn}
              onChange={(e) => {
                setStartsOn(e.target.value);
                setMessage(null);
              }}
            />
          </div>
          <div className={a.field}>
            <label htmlFor="banner-ends">끝 (비우면 계속)</label>
            <input
              id="banner-ends"
              type="date"
              className={a.input}
              aria-invalid={bad("endsOn")}
              aria-describedby={bad("endsOn") ? "banner-form-error" : undefined}
              value={endsOn}
              onChange={(e) => {
                setEndsOn(e.target.value);
                setMessage(null);
              }}
            />
          </div>
        </div>
      ) : null}
      <div className={a.field}>
        <span className={a.fieldLabel}>미리보기</span>
        <div
          className={`${f.preview} ${slot === "side" ? f.side : ""}`}
          data-banner-preview=""
        >
          {previewUrl ? (
            <BannerPicture
              imgClassName={f.img}
              src={previewUrl}
              width={frame.width}
              height={frame.height}
              alt={altText.trim()}
              isAd={isAd}
              small={slot === "side"}
            />
          ) : (
            <span
              className={`${f.img} ${f.empty}`}
              aria-hidden="true"
              data-banner-image-empty=""
            />
          )}
        </div>
      </div>
      <div role="status">
        {message && (
          <p className={a.errorLine} id="banner-form-error">
            <span className={a.errorMark} aria-hidden="true">
              !
            </span>
            {message.text}
          </p>
        )}
      </div>
      <div className={a.btnRow}>
        <button type="submit" className={a.btn} aria-disabled={busy}>
          {busy ? "올리는 중…" : "올리기"}
        </button>
        {editing && (
          <>
            <button
              type="button"
              className={`${a.btn} ${a.btnLine}`}
              onClick={() => {
                clear(); // [취소]로 버림(INV-L20)
                onStopEditing();
              }}
              aria-disabled={busy}
            >
              고치기 그만두기
            </button>
            <RemoveBannerButton
              bannerId={editing.id}
              bannerLabel={editing.label}
              onDone={(text) => {
                onSaved(text);
                onStopEditing();
              }}
            />
          </>
        )}
      </div>
    </form>
  );
}
