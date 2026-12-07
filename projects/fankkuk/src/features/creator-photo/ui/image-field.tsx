"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PHOTO_ACCEPT } from "@/shared/lib/image/photo-limits";
import { photoPickProblem } from "@/shared/lib/image/photo-pick";
import { PHOTO_PROBLEM_MESSAGE } from "@/shared/lib/image/photo-problem";
import { HelpList } from "@/shared/ui/help-list";
import { PhotoCropDialog, type CropFrame, type NamedCropFrame } from "@/shared/ui/photo-crop-dialog";
import s from "./image-field.module.css";

// 사진 한 칸(프로필 사진·배경사진·팬덤 심볼) — 크리에이터 「프로필 수정」·「상세 설정」(팬마크)이 같이 쓴다 — 고르면 바로 서버로 보낸다. 서버가 열어 보고 사진 정보를 지운 뒤 다시 굽는다(creator-link INV-E9).
// 파일 칸은 sr-only 로 숨기고 라벨을 버튼 모양으로 보인다(키보드·화면 읽기는 그대로). 결과 문구는 파일 칸의 설명으로 이어 읽힌다.
// crop 을 넘긴 칸은 고른 뒤 자르기 창을 먼저 띄우고, 「저장」을 누르면 자른 사진을 보낸다 — 「취소」면 아무것도 보내지 않는다(2026-12-06 사용자 지시).
// 틀이 여럿이면(배경 사진의 PC·모바일) 창에서 틀마다 구역을 고르고, 첫 틀의 파일과 나머지 파일을 함께 upload 로 넘긴다(2026-12-06 사용자 지시).
// 보내기 전 검사(종류·크기)는 안내일 뿐이다 — 판단은 서버가 다시 한다. 버튼 아래 안내는 점 목록(크기·용량·형식 등, 2026-12-05)이고 파일 칸의 설명으로 이어 읽힌다.
// 2026-12-06 v4(design-rules 58절): 크리에이터 프로필 수정만 안내를 한 줄(helpStyle="line")로, 사진 줄(layout="photo" — 2026-12-07 부터 PC 도 사진 옆에 버튼·안내)·팬마크 칸(layout="mark")으로 그린다.
// 다른 화면은 기본값(점 목록 · row/top/side) 그대로다.

export type ImageSendResult = { kind: "ok"; path: string | null } | { kind: "login" } | { kind: "failed"; message: string };

/** 자르기 — 틀 하나(비율·모양) 또는 여럿(frames, 순서대로 파일이 나온다) */
export type ImageCrop = { title: string } & (CropFrame | { frames: readonly NamedCropFrame[] });

/** 칸 이름 — 직접 그리거나(label), 바깥에 같은 이름의 제목이 이미 보이면 그 제목의 id(labelledBy)로 읽힌다(같은 이름을 두 번 읽지 않게). 둘 중 하나만 */
type ImageFieldName = { label: string; labelledBy?: never } | { label?: never; labelledBy: string };

export function ImageField({
  id,
  label,
  labelledBy,
  view,
  hasImage,
  pickLabel,
  removeLabel,
  help,
  layout = "row",
  helpStyle = "list",
  crop,
  upload,
  remove,
  onSaved,
  onLogin,
  savedText,
  removedText,
}: {
  id: string;
} & ImageFieldName & {
  /** 지금 사진 보기 — 화면 위 미리보기가 이미 보여 주면 없다 */
  view?: ReactNode;
  hasImage: boolean;
  pickLabel: string;
  /** 지우기 버튼 글자 — 지우기(remove)를 넘긴 칸에만 있다(프로필 사진은 지우기가 없다. 배경 사진·팬덤 마크는 「사진 삭제」·「삭제」가 있다 — 2026-12-06 v4) */
  removeLabel?: string;
  /** 버튼 아래 안내 목록 한 줄씩(크기·용량·형식 …) — 시안 upload-hint-list-20261204 */
  help: readonly string[];
  /** 배치 — row: 사진 옆 버튼(가운데 맞춤) · top: 사진 옆 버튼(사진 윗선에 맞춤) · side: 왼쪽 사진, 오른쪽에 버튼·안내(배경 사진)
   *  · photo: 사진 옆에 버튼·안내(2026-12-07 PC·휴대폰 같은 줄) · mark: 그림 칸 — 비었으면 칸 자체가 점선 올리기 버튼, 있으면 그림 아래 밑줄 글자 「변경」·「삭제」 */
  layout?: "row" | "top" | "side" | "photo" | "mark";
  /** 안내 모양 — list: 점 목록(기본) · line: 「 · 」로 이은 한 줄 · outside: 부르는 쪽이 `${id}-hint` 를 칸 밖에 그린다(팬마크 — 카드 아래 한 줄) */
  helpStyle?: "list" | "line" | "outside";
  /** 고른 뒤 자르기 — 창 제목과 틀 비율·모양. 없으면 고른 사진을 그대로 보낸다(서버가 가운데를 맞춘다) */
  crop?: ImageCrop;
  /** 보내기 — 틀이 여럿이면 rest 에 두 번째 틀부터의 파일이 순서대로 온다 */
  upload: (file: File, ...rest: File[]) => Promise<ImageSendResult>;
  remove?: () => Promise<ImageSendResult>;
  /** 저장된 새 경로(지웠으면 null) */
  onSaved: (path: string | null) => void;
  onLogin: () => void;
  savedText: string;
  removedText?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [cropping, setCropping] = useState<File | null>(null);
  // 올리기·지우기가 끝나면 초점을 사진 고르기 칸으로 — 그동안 칸이 꺼져 있어(busy), 자르기 창을 닫으며 돌려준 초점·사라진 「삭제」 버튼의 초점이
  // 문서 맨 앞으로 빠진다(2026-12-06 ux-reviewer, 키보드로 「저장」). 칸이 다시 켜진 뒤에 옮기고, 그사이 다른 곳에 초점을 두었으면 옮기지 않는다
  const [focusPick, setFocusPick] = useState(false);
  useEffect(() => {
    if (!focusPick || busy) return;
    setFocusPick(false);
    const active = document.activeElement;
    if (active === null || active === document.body) fileRef.current?.focus();
  }, [focusPick, busy]);

  const finish = (r: ImageSendResult, okText: string) => {
    setBusy(false);
    setFocusPick(true);
    if (fileRef.current) fileRef.current.value = "";
    if (r.kind === "login") return onLogin();
    if (r.kind === "failed") return setMsg({ ok: false, text: r.message });
    onSaved(r.path);
    setMsg({ ok: true, text: okText });
  };

  const picked = async (file: File | undefined) => {
    if (!file || busy) return;
    const problem = photoPickProblem(file);
    if (problem) {
      setMsg({ ok: false, text: problem });
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setMsg(null);
    if (crop) return setCropping(file);
    await send(file);
  };

  const send = async (file: File, ...rest: File[]) => {
    setBusy(true);
    setMsg(null);
    finish(await upload(file, ...rest), savedText);
  };

  const cropped = (files: readonly File[] | null) => {
    setCropping(null);
    if (fileRef.current) fileRef.current.value = "";
    const [first, ...rest] = files ?? [];
    if (!first) return setMsg({ ok: false, text: PHOTO_PROBLEM_MESSAGE.unreadable });
    void send(first, ...rest);
  };

  const cropCancelled = () => {
    setCropping(null);
    if (fileRef.current) fileRef.current.value = ""; // 같은 사진을 다시 골라도 창이 다시 뜨게
  };

  const removeNow = async () => {
    if (busy || !remove) return;
    setBusy(true);
    setMsg(null);
    finish(await remove(), removedText ?? "");
  };

  const off = busy;
  const fileInput = (
    <input
      className={`sr-only ${s.file}`}
      id={id}
      ref={fileRef}
      type="file"
      accept={PHOTO_ACCEPT}
      disabled={off}
      aria-describedby={`${id}-hint ${id}-msg`}
      onChange={(e) => void picked(e.currentTarget.files?.[0])}
    />
  );
  const buttons = (
    <div className={s.btns}>
      {fileInput}
      <label className={`btn btn--line ${s.pick}`} htmlFor={id} aria-disabled={off}>
        {busy ? "저장 중…" : pickLabel}
      </label>
      {hasImage && remove ? (
        // 칸 안의 지우기는 밑줄 글자 버튼(design-prompt 1-3) — 올리기(선 버튼)와 무게를 나눈다
        <button className="btn btn--text" type="button" aria-disabled={busy} onClick={() => void removeNow()}>
          {removeLabel}
        </button>
      ) : null}
    </div>
  );
  const notes = (
    <>
      {helpStyle === "list" ? <HelpList id={`${id}-hint`} lines={help} /> : null}
      {helpStyle === "line" ? (
        <p className={s.helpLine} id={`${id}-hint`}>
          {help.join(" · ")}
        </p>
      ) : null}
      <p className={`${s.msg} ${msg && !msg.ok ? "err" : s.hint}`} role="status" id={`${id}-msg`}>
        {msg?.text}
      </p>
    </>
  );
  // 창은 사진을 고른 동안만 그린다 — 닫힌 창의 제목·버튼이 칸 안에 남지 않게
  const cropDialog =
    crop && cropping ? (
      "frames" in crop ? (
        <PhotoCropDialog file={cropping} title={crop.title} frames={crop.frames} onDone={cropped} onCancel={cropCancelled} />
      ) : (
        <PhotoCropDialog file={cropping} title={crop.title} frame={crop} onDone={(f) => cropped(f ? [f] : null)} onCancel={cropCancelled} />
      )
    ) : null;
  if (layout === "mark") {
    // 그림 칸(96) — 비었으면 칸 자체가 올리기 버튼(점선, 추가 버튼과 같은 표시 — 27절), 있으면 그림 아래 밑줄 글자 「변경」·「삭제」
    return (
      <div className={`${s.fld} ${s.mark}`} role="group" aria-labelledby={labelledBy ?? `${id}-t`}>
        {labelledBy ? null : (
          <p className={s.lbl} id={`${id}-t`}>
            {label}
          </p>
        )}
        {fileInput}
        {hasImage ? (
          <>
            {view ?? null}
            <div className={s.markActs}>
              <label className={`btn btn--text btn--sm ${s.pick}`} htmlFor={id} aria-disabled={off}>
                {busy ? "저장 중…" : "변경"}
              </label>
              {remove ? (
                <button className="btn btn--text btn--sm" type="button" aria-disabled={busy} onClick={() => void removeNow()}>
                  {removeLabel}
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <label className={`${s.markEmpty} ${s.pick}`} htmlFor={id} aria-disabled={off}>
            <span aria-hidden="true">↑</span>
            {busy ? "저장 중…" : pickLabel}
          </label>
        )}
        {notes}
        {cropDialog}
      </div>
    );
  }
  if (layout === "photo") {
    // 사진 줄 — 사진 왼쪽, 오른쪽에 버튼 · 안내 한 줄(58절, 2026-12-07 부터 PC·휴대폰 같음)
    return (
      <div className={`${s.fld} ${s.photo}`} role="group" aria-labelledby={labelledBy ?? `${id}-t`}>
        {labelledBy ? null : (
          <p className={s.lbl} id={`${id}-t`}>
            {label}
          </p>
        )}
        {view ?? null}
        <div className={s.photoMain}>
          {buttons}
          {notes}
        </div>
        {cropDialog}
      </div>
    );
  }
  return (
    <div className={`${s.fld} ${layout === "side" ? s.side : ""}`} role="group" aria-labelledby={labelledBy ?? `${id}-t`}>
      {labelledBy ? null : (
        <p className={s.lbl} id={`${id}-t`}>
          {label}
        </p>
      )}
      {layout === "side" ? (
        <>
          {view ?? null}
          <div className={s.sideMain}>
            {buttons}
            {notes}
          </div>
          {cropDialog}
        </>
      ) : (
        <>
          <div className={`${s.imgRow} ${layout === "top" ? s.top : ""}`}>
            {view ?? null}
            {/* 버튼 바로 아래 안내 목록 — 사진 오른쪽 한 열(시안 upload-hint-list-20261204 .main) */}
            <div className={s.stack}>
              {buttons}
              {notes}
            </div>
          </div>
          {cropDialog}
        </>
      )}
    </div>
  );
}
