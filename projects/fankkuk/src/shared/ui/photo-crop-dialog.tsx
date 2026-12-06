"use client";

import { useEffect, useId, useState } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { cropPhoto } from "@/shared/lib/image/crop-photo";
import { StepDialog } from "./step-dialog";
import m from "./photo-crop-dialog.module.css";

// 사진 자르기 창 — 고른 사진 위에 정해진 비율의 틀을 두고, 사진을 끌어 옮기고 확대해 틀 안에 들어갈 구역을 고른다(react-easy-crop).
// 틀은 늘 가운데에 있고 비율은 부르는 쪽이 정한다(프로필 사진 1:1 둥근 틀, 배경 사진 가로형 …). 처음에는 사진 가운데·확대 없음 — 그대로 저장하면 지금까지처럼 가운데를 자른 것과 같다.
// 창 틀·버튼 줄은 사이트 공통 모달(step-dialog, design-rules 43절). 「저장」을 누르면 자른 파일을 onDone 으로 넘기고 창은 부르는 쪽이 닫는다.
// 사진 끌기·휠 확대·화살표 키 옮기기는 라이브러리가 맡는다. 확대는 아래 막대(키보드로도 움직인다)로도 바꾼다.

export type CropFrame = {
  /** 틀 비율(가로 ÷ 세로) */
  aspect: number;
  /** 틀 모양 — 프로필 사진처럼 동그랗게 보이는 자리는 round */
  shape?: "rect" | "round";
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

/** 결과 긴 변 상한 — 서버가 다시 굽는 크기(정사각 512 · 가로형 긴 변 1280)보다 넉넉하고, PNG 로 만들어도 올리기 상한(10MB) 안에 든다 */
export function cropMaxLongSide(aspect: number): number {
  return aspect === 1 ? 1024 : 1600;
}

export function PhotoCropDialog({
  file,
  title,
  frame,
  onDone,
  onCancel,
}: {
  /** 자를 사진 — null 이면 창이 닫혀 있다 */
  file: File | null;
  /** 창 제목 — 「프로필 사진 자르기」 */
  title: string;
  frame: CropFrame;
  /** 자른 파일(만들지 못했으면 null — 부르는 쪽이 안내한다) */
  onDone: (cropped: File | null) => void;
  onCancel: () => void;
}) {
  // 사진 임시 주소는 효과 안에서 만들고 같은 효과의 정리에서 버린다 — 개발 서버(StrictMode)는 효과를 정리했다 다시 돌리므로,
  // 렌더 때(useMemo) 만들고 효과 정리에서 버리면 다시 돌 때 버려진 주소를 그대로 써서 사진을 못 읽는다(2026-12-06).
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setSrc(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const zoomId = useId();
  const [shownFor, setShownFor] = useState<File | null>(null);

  // 새 사진을 열 때마다 처음(가운데·확대 없음)부터
  if (file !== shownFor) {
    setShownFor(file);
    setCrop({ x: 0, y: 0 });
    setZoom(MIN_ZOOM);
    setArea(null);
    setBusy(false);
  }

  const save = async () => {
    if (!file || !src || !area || busy) return;
    setBusy(true);
    const out = await cropPhoto(src, area, { name: file.name, type: file.type }, cropMaxLongSide(frame.aspect));
    setBusy(false);
    onDone(out);
  };

  const notReady = area === null || busy;

  return (
    <StepDialog
      open={file !== null}
      title={title}
      busy={busy}
      onRequestClose={onCancel}
      footer={
        <>
          {/* 자르는 중에는 닫지 않는다 — 닫힌 뒤 자르기가 끝나면 onDone 이 불려 사진이 올라간다(2026-12-06 code-reviewer). 창의 닫기·Esc 도 busy 로 막힌다 */}
          <button className="btn btn--line" type="button" onClick={busy ? undefined : onCancel} aria-disabled={busy || undefined}>
            취소
          </button>
          <button className="btn" type="button" onClick={() => void save()} aria-disabled={notReady || undefined}>
            {busy ? "저장 중…" : "저장"}
          </button>
        </>
      }
    >
      <div className={m.stage} data-crop-stage="">
        {src ? (
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            aspect={frame.aspect}
            cropShape={frame.shape ?? "rect"}
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => setArea(pixels)}
            mediaProps={{ alt: "", onError: () => onDone(null) }}
            cropperProps={{ "aria-label": "자를 구역" }}
            classes={{ containerClassName: m.box, cropAreaClassName: m.frame }}
          />
        ) : null}
      </div>
      <div className={m.zoom}>
        <label htmlFor={zoomId}>확대</label>
        <input
          id={zoomId}
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.currentTarget.value))}
          aria-valuetext={`${Math.round(zoom * 100)}%`}
        />
      </div>
    </StepDialog>
  );
}
