"use client";

import { useEffect, useId, useState } from "react";
import Cropper, { type Area, type MediaSize, type Point } from "react-easy-crop";
import { centeredCropArea, cropPhoto } from "@/shared/lib/image/crop-photo";
import { StepDialog } from "./step-dialog";
import m from "./photo-crop-dialog.module.css";

// 사진 자르기 창 — 고른 사진 위에 정해진 비율의 틀을 두고, 사진을 끌어 옮기고 확대해 틀 안에 들어갈 구역을 고른다(react-easy-crop).
// 틀은 늘 가운데에 있고 비율은 부르는 쪽이 정한다(프로필 사진 1:1 둥근 틀, 배경 사진 가로형 …). 처음에는 사진 가운데·확대 없음 — 그대로 저장하면 지금까지처럼 가운데를 자른 것과 같다.
// 틀이 여럿이면(frames) 창 위의 버튼으로 틀을 바꿔 가며 같은 사진에서 틀마다 구역을 고르고, 「저장」 한 번에 틀 순서대로 파일을 넘긴다.
//   틀마다 옮긴 자리·확대를 따로 기억한다. 열어 보지 않은 틀은 사진 가운데의 가장 큰 구역으로 자른다(그대로 저장해도 된다).
// 창 틀·버튼 줄은 사이트 공통 모달(step-dialog, design-rules 43절). 「저장」을 누르면 자른 파일을 onDone 으로 넘기고 창은 부르는 쪽이 닫는다.
// 사진 끌기·휠 확대·화살표 키 옮기기는 라이브러리가 맡는다. 확대는 아래 막대(키보드로도 움직인다)로도 바꾼다.

export type CropFrame = {
  /** 틀 비율(가로 ÷ 세로) */
  aspect: number;
  /** 틀 모양 — 프로필 사진처럼 동그랗게 보이는 자리는 round */
  shape?: "rect" | "round";
};

/** 여러 틀 가운데 하나 — label 은 틀을 고르는 버튼 이름 */
export type NamedCropFrame = CropFrame & { key: string; label: string };

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

/** 결과 긴 변 상한 — 서버가 다시 굽는 크기(정사각 512 · 가로형 긴 변 1280)보다 넉넉하고, PNG 로 만들어도 올리기 상한(10MB) 안에 든다 */
export function cropMaxLongSide(aspect: number): number {
  return aspect === 1 ? 1024 : 1600;
}

/** 틀이 여럿일 때의 결과 긴 변 상한 — 한 번에 파일 여럿을 보내므로 서버가 다시 굽는 긴 변(1280)에 맞춘다. 2:1 PNG 둘도 올리기 상한 안 */
export const CROP_MULTI_LONG_SIDE = 1280;

type View = { crop: Point; zoom: number; area: Area | null };
const START: View = { crop: { x: 0, y: 0 }, zoom: MIN_ZOOM, area: null };

type Common = {
  /** 자를 사진 — null 이면 창이 닫혀 있다 */
  file: File | null;
  /** 창 제목 — 「프로필 사진 자르기」 */
  title: string;
  onCancel: () => void;
};
type SingleProps = Common & {
  frame: CropFrame;
  frames?: never;
  /** 자른 파일(만들지 못했으면 null — 부르는 쪽이 안내한다) */
  onDone: (cropped: File | null) => void;
};
type MultiProps = Common & {
  frame?: never;
  /** 틀 여럿 — 순서대로 파일을 넘긴다 */
  frames: readonly NamedCropFrame[];
  /** 틀 순서대로 자른 파일(하나라도 만들지 못했으면 null) */
  onDone: (cropped: File[] | null) => void;
};

export function PhotoCropDialog(props: SingleProps | MultiProps) {
  const { file, title, onCancel } = props;
  const frames: readonly NamedCropFrame[] = props.frames ?? [{ ...props.frame, key: "only", label: "" }];
  const multi = props.frames !== undefined;
  const fail = () => props.onDone(null);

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

  const [views, setViews] = useState<Record<string, View>>({});
  const [activeKey, setActiveKey] = useState<string>(frames[0]!.key);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const zoomId = useId();
  const hintId = useId();
  const [shownFor, setShownFor] = useState<File | null>(null);

  // 새 사진을 열 때마다 처음(첫 틀 · 가운데 · 확대 없음)부터
  if (file !== shownFor) {
    setShownFor(file);
    setViews({});
    setActiveKey(frames[0]!.key);
    setNatural(null);
    setBusy(false);
  }

  const active = frames.find((f) => f.key === activeKey) ?? frames[0]!;
  const view = views[active.key] ?? START;
  const setView = (patch: Partial<View>) => setViews((v) => ({ ...v, [active.key]: { ...(v[active.key] ?? START), ...patch } }));

  /** 저장할 구역 — 고른 구역, 열어 보지 않은 틀은 사진 가운데의 가장 큰 구역 */
  const areaOf = (f: NamedCropFrame): Area | null => views[f.key]?.area ?? (natural ? centeredCropArea(natural, f.aspect) : null);

  const save = async () => {
    if (!file || !src || busy) return;
    const areas = frames.map(areaOf);
    if (areas.some((a) => a === null)) return;
    setBusy(true);
    const source = { name: file.name, type: file.type };
    const outs = await Promise.all(
      frames.map((f, i) => cropPhoto(src, areas[i]!, source, multi ? CROP_MULTI_LONG_SIDE : cropMaxLongSide(f.aspect))),
    );
    setBusy(false);
    if (props.frames !== undefined) props.onDone(outs.every((o): o is File => o !== null) ? outs : null);
    else props.onDone(outs[0] ?? null);
  };

  // 저장은 모든 틀의 구역이 정해졌을 때만 — 지금 틀만 보면 다른 틀이 비어 있을 때 눌러도 아무 일이 없다(2026-12-06 code-reviewer)
  const notReady = busy || frames.some((f) => areaOf(f) === null);

  return (
    <StepDialog
      open={file !== null}
      title={title}
      busy={busy}
      onRequestClose={onCancel}
      footerAlign="end"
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
      {multi ? (
        <div className={`chips ${m.frames}`} role="group" aria-label="자를 화면">
          {frames.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`chip ${m.frameBtn}`}
              aria-pressed={f.key === active.key}
              onClick={busy ? undefined : () => setActiveKey(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
      ) : null}
      {/* 사진 칸과 확대 막대는 한 묶음 — 창 본문의 칸 사이 간격(24)을 받으면 막대가 사진에서 떨어져 보인다(2026-12-06 ui-reviewer) */}
      <div className={m.crop} data-crop-group="">
        <div className={m.stage} data-crop-stage="">
          {src ? (
            <Cropper
              key={active.key}
              image={src}
              crop={view.crop}
              zoom={view.zoom}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              aspect={active.aspect}
              cropShape={active.shape ?? "rect"}
              showGrid={false}
              onCropChange={(crop) => setView({ crop })}
              onZoomChange={(zoom) => setView({ zoom })}
              onCropComplete={(_, pixels) => setView({ area: pixels })}
              onMediaLoaded={(size: MediaSize) => setNatural({ width: size.naturalWidth, height: size.naturalHeight })}
              mediaProps={{ alt: "", onError: fail }}
              // 초점은 틀이 받는다(라이브러리가 틀에 tabIndex 0). 역할 없는 칸의 이름은 낭독기가 읽지 않을 수 있어 묶음으로 둔다(2026-12-06 ui-reviewer)
              cropperProps={{ role: "group", "aria-label": multi ? `자를 구역 — ${active.label}` : "자를 구역", "aria-describedby": hintId }}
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
            value={view.zoom}
            onChange={(e) => setView({ zoom: Number(e.currentTarget.value) })}
            aria-valuetext={`${Math.round(view.zoom * 100)}%`}
          />
        </div>
        <p id={hintId} className="sr-only">
          화살표 키로 사진을 옮길 수 있습니다.
        </p>
      </div>
    </StepDialog>
  );
}
