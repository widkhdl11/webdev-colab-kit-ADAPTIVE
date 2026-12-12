import sharp from "sharp";
import { PHOTO_FORMATS, PHOTO_MAX_BYTES, PHOTO_MAX_PIXELS } from "./photo-limits";
import type { PhotoProblem } from "./photo-problem";

// 올린 사진을 서버에서 다시 만든다 — 받은 바이트를 실제로 열어 보고(그림 크기 상한), 방향을 바로잡은 뒤 크기를 맞춰 webp 로 새로 쓴다.
// sharp 는 따로 지시하지 않으면 사진 정보(EXIF·GPS·ICC·XMP)를 결과에 옮기지 않는다 — 결과에 남는 것은 그림뿐이다.
// 원본 바이트는 이 함수 밖으로 나가지 않는다(부르는 쪽이 저장하지 않는다).
// 크기 맞추기: square = 가운데 정사각으로 잘라 한 변 side / fit = 긴 변이 longSide 를 넘으면 줄인다(작은 사진은 키우지 않는다) /
// exact = 자르지 않고 width×height 로 늘이거나 줄인다(비율이 거의 같은 그림만 — 부르는 쪽이 비율을 먼저 본다. 광고 배너 INV-Y4).

export type Reencode = { kind: "square"; side: number } | { kind: "fit"; longSide: number } | { kind: "exact"; width: number; height: number };

export type ReencodeResult = { ok: true; webp: Buffer<ArrayBuffer> } | { ok: false; problem: PhotoProblem };

/** 받는 파일 — 크기 상한과 열어 본 형식(sharp 의 format 이름). 기본은 사진 상한(10MB · jpeg·png·webp). */
export type ReencodeAccept = { maxBytes: number; formats: readonly string[] };

const PHOTO_ACCEPT_FORMATS: ReencodeAccept = { maxBytes: PHOTO_MAX_BYTES, formats: PHOTO_FORMATS };

/**
 * 보통 ArrayBuffer 위의 바이트로 바꾼다 — 이미 그렇다면 그대로.
 * sharp 의 WebAssembly 판(그 컴퓨터용 네이티브 판이 설치되지 않았을 때 쓰인다)은 결과를 SharedArrayBuffer 위의 Buffer 로 준다.
 * Node 의 fetch 는 그런 본문을 바이트로 보지 않고 글자로 바꿔 보내서 저장소에 깨진 파일이 남는다(2026-12-12 로컬에서 44바이트 → 54바이트, 깨진 자리마다 EF BF BD).
 */
export function ownedBytes(buf: Buffer): Buffer<ArrayBuffer> {
  if (onPlainArrayBuffer(buf)) return buf;
  const copy = new ArrayBuffer(buf.byteLength);
  new Uint8Array(copy).set(buf);
  return Buffer.from(copy);
}

function onPlainArrayBuffer(buf: Buffer): buf is Buffer<ArrayBuffer> {
  return buf.buffer instanceof ArrayBuffer;
}

export async function reencodePhoto(bytes: Uint8Array, size: Reencode, accept: ReencodeAccept = PHOTO_ACCEPT_FORMATS): Promise<ReencodeResult> {
  if (bytes.byteLength === 0) return { ok: false, problem: "empty" };
  if (bytes.byteLength > accept.maxBytes) return { ok: false, problem: "too_large_file" };
  try {
    const opts = { limitInputPixels: PHOTO_MAX_PIXELS, failOn: "error" as const };
    // 확장자·브라우저가 붙인 종류는 믿지 않는다 — 내용을 열어 본 형식으로만 판단한다
    const meta = await sharp(bytes, opts).metadata();
    if (!meta.format || !accept.formats.includes(meta.format)) return { ok: false, problem: "not_supported" };
    if (!meta.width || !meta.height || meta.width * meta.height > PHOTO_MAX_PIXELS) return { ok: false, problem: "too_many_pixels" };
    const turned = sharp(bytes, opts).rotate(); // 사진 정보의 방향 값대로 돌린 뒤(그 값은 결과에 남지 않는다)
    const sized =
      size.kind === "square"
        ? turned.resize(size.side, size.side, { fit: "cover", position: "centre" })
        : size.kind === "exact"
          ? turned.resize(size.width, size.height, { fit: "fill" })
          : turned.resize(size.longSide, size.longSide, { fit: "inside", withoutEnlargement: true });
    return { ok: true, webp: ownedBytes(await sized.webp({ quality: 82 }).toBuffer()) };
  } catch {
    return { ok: false, problem: "unreadable" };
  }
}
