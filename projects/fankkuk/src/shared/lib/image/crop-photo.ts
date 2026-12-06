// 고른 사진에서 사용자가 정한 구역만 잘라 새 파일로 만든다(브라우저 canvas) — 자르기 창(shared/ui/photo-crop-dialog)이 쓴다.
// 결과는 그대로 서버로 간다. 서버는 받은 파일을 다시 열어 보고 크기를 맞춰 새로 굽는다 — 여기서 만든 파일도 믿지 않는다.
// 크기: 자른 구역의 긴 변이 maxLongSide 를 넘으면 줄인다(작은 사진은 키우지 않는다). 상한을 두는 이유는 올리기 상한(10MB)을 넘지 않게 하려는 것이다.
// 형식: 원본이 JPEG 면 JPEG(품질 0.92), PNG·WebP 면 PNG — 투명한 바탕(팬마크 등)을 잃지 않게. 서버가 받는 형식(jpeg·png·webp) 안이다.

export type CropArea = { x: number; y: number; width: number; height: number };

/** 자른 구역을 담을 결과 크기 — 긴 변이 maxLongSide 이하가 되게 같은 비율로 줄인다. 1px 아래로 내려가지 않는다 */
export function cropOutputSize(area: Pick<CropArea, "width" | "height">, maxLongSide: number): { width: number; height: number } {
  const w = Math.max(1, Math.round(area.width));
  const h = Math.max(1, Math.round(area.height));
  const scale = Math.min(1, maxLongSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/** 사진(원본 화소)에서 비율 aspect(가로 ÷ 세로)로 잘라 낼 수 있는 가장 큰 가운데 구역 — 자르기 창에서 아직 열어 보지 않은 틀의 처음 구역 */
export function centeredCropArea(natural: { width: number; height: number }, aspect: number): CropArea {
  const W = Math.max(1, natural.width);
  const H = Math.max(1, natural.height);
  const width = Math.min(W, H * aspect);
  const height = width / aspect;
  return { x: Math.round((W - width) / 2), y: Math.round((H - height) / 2), width: Math.round(width), height: Math.round(height) };
}

/** 결과 형식 — JPEG 원본만 JPEG, 나머지는 투명을 지키는 PNG */
export function cropOutputType(sourceType: string): "image/jpeg" | "image/png" {
  return sourceType === "image/jpeg" ? "image/jpeg" : "image/png";
}

/** 결과 파일 이름 — 원래 이름의 확장자만 결과 형식에 맞춘다 */
export function cropOutputName(sourceName: string, type: "image/jpeg" | "image/png"): string {
  const base = sourceName.replace(/\.[^./\\]*$/, "") || "photo";
  return `${base}.${type === "image/jpeg" ? "jpg" : "png"}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

/** src(고른 파일의 object URL)에서 area(원본 화소 기준)를 잘라 새 파일로. 실패하면 null */
export async function cropPhoto(src: string, area: CropArea, source: { name: string; type: string }, maxLongSide: number): Promise<File | null> {
  try {
    // 브라우저는 사진 정보의 방향 값대로 돌린 그림을 그린다 — 자르기 창이 보여 준 방향과 같다
    const img = await loadImage(src);
    const out = cropOutputSize(area, maxLongSide);
    const canvas = document.createElement("canvas");
    canvas.width = out.width;
    canvas.height = out.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, out.width, out.height);
    const type = cropOutputType(source.type);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    if (!blob) return null;
    return new File([blob], cropOutputName(source.name, type), { type });
  } catch {
    return null;
  }
}
