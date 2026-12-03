// 사진 없는 얼굴 자리표시 — 사용자가 정한 회색 고양이 실루엣(2026-12-03).
// 원형으로 잘라도 귀가 남도록 이미지에 여백을 포함한다. 크기는 전역 .face 또는 넘겨받은 className.
// index·tone 은 예전 그림(줄마다 바탕색을 돌려 씀)의 인자라 지금은 쓰지 않는다 — 부르는 쪽 12곳을 그대로 두려고 받기만 한다.
const DEFAULT_FACE_SRC = "/img/default-face/cat-silhouette.webp";

export function FaceAvatar({ className = "face" }: { index?: number; tone?: string; className?: string }) {
  return (
    <img
      className={className}
      src={DEFAULT_FACE_SRC}
      alt=""
      aria-hidden="true"
      width={240}
      height={240}
      style={{ objectFit: "cover", borderRadius: "50%" }}
    />
  );
}
