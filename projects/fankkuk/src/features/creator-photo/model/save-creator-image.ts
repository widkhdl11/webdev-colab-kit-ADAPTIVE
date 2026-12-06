import { z } from "zod";
import { backgroundMobilePath } from "@/entities/creator/model/link-images";
import { PHOTO_PROBLEM_MESSAGE } from "@/shared/lib/image/photo-problem";
import { reencodePhoto, type Reencode } from "@/shared/lib/image/reencode-photo";
import { NO_CREATOR, photoGate, removeOldFile, uploadVersioned, type PhotoDeps, type PhotoFailure, type PhotoWhat } from "./photo-slot";
import { PHOTO_SIDE } from "./process-photo";

// 프로필 배경사진·팬덤 심볼 저장·지우기 (creator-link INV-E1·E9·E12, 「내 팬꾹 꾸미기」). 사람 확인·판 번호·올리기·붙이기·옛 파일 지우기는
// 프로필 사진과 같은 공용 흐름(photo-slot)을 따른다.
// - 받은 바이트를 열어 보고 사진 정보를 지운 뒤 다시 굽는다(reencodePhoto). 배경사진은 비율을 두고 긴 변만 줄이고, 심볼은 가운데 정사각으로 자른다.
//   원본은 저장하지 않는다.
// - 경로({크리에이터 ID}/bg-{판}.webp · /sym-{판}.webp)의 판은 DB 가 정한다(creator_image_next · set_creator_image — 비밀 키로만 부른다).
// - 심볼도 권리 확인 체크 없이 받는다(INV-E12 — 2026-12-05 체크 칸을 빼고 화면 안내 목록의 권리 안내 줄로 바꿨다). DB 에 체크 값을 보내지 않는다.
// - 배경사진은 PC(2.8:1)·모바일(2:1) 두 장을 함께 받는다(INV-E9, 2026-12-06). 같은 판으로 {ID}/bgm-{판}.webp + {ID}/bgm-{판}-m.webp 에 올리고,
//   DB 에는 PC 경로 하나만 붙인다(짝은 파일 이름으로 정해진다). 바꾸거나 지울 때 옛 짝도 지운다.
//   모바일 파일이 없으면 예전처럼 한 장({ID}/bg-{판}.webp)으로 저장한다 — 화면은 그 사진을 PC·모바일 둘 다에 쓴다.
// - 붙이거나 뗀 뒤의 미리보기 고르기를 DB 가 돌려준다 — 심볼을 떼면 DB 가 프로필 사진으로 되돌리므로 화면은 이 값을 받아 쓴다(INV-E10).

export type CreatorImageKind = "background" | "symbol";

/** 배경사진 긴 변 — 링크 페이지 맨 위·공지 이미지 위쪽에 쓴다. 공지 이미지 가장 큰 폭(1200)을 덮는다. */
export const BACKGROUND_LONG_SIDE = 1280;

const SIZE: Record<CreatorImageKind, Reencode> = {
  background: { kind: "fit", longSide: BACKGROUND_LONG_SIDE },
  symbol: { kind: "square", side: PHOTO_SIDE },
};

const FILE_PREFIX: Record<CreatorImageKind, string> = { background: "bg-", symbol: "sym-" };

/** 사진 종류의 이름 — 거부 문구에 쓴다. */
export const IMAGE_LABEL: Record<CreatorImageKind, PhotoWhat> = { background: "배경사진", symbol: "팬마크" };

/** DB 가 돌려주는 미리보기 고른 값(preview_pick) — 심볼을 떼면 DB 가 photo 로 되돌린다. 2026-12-06 부터 화면·미리보기는 읽지 않는다(creator-link INV-E10) */
type StoredPreviewPick = "photo" | "symbol";

export type ImageResult = { ok: true; path: string | null; previewPick: StoredPreviewPick } | PhotoFailure;

const attachedSchema = z.array(z.object({ old_path: z.string().nullable(), preview_pick: z.enum(["photo", "symbol"]) })).length(1);

function readAttached(data: unknown): { oldPath: string | null; previewPick: StoredPreviewPick } {
  const [row] = attachedSchema.parse(data);
  return { oldPath: row!.old_path, previewPick: row!.preview_pick };
}

/** 옛 파일과(배경사진이면) 그 모바일 짝을 지운다 */
async function removeOld(deps: PhotoDeps, oldPath: string | null): Promise<void> {
  await removeOldFile(deps.admin, oldPath);
  await removeOldFile(deps.admin, backgroundMobilePath(oldPath));
}

/** file — 배경사진이면 PC 구역, 심볼이면 정사각. mobile — 배경사진의 모바일(2:1) 구역(심볼에는 받지 않는다) */
/** 본 경로(bgm-{판}.webp)의 모바일 짝 경로 — 꼴이 아니면 짝을 올리지 않고 멈춘다(라우트가 500) */
function pairPathOf(main: string): string {
  const pairPath = backgroundMobilePath(main);
  if (!pairPath) throw new Error("배경사진 짝 경로를 만들지 못했다");
  return pairPath;
}

export async function saveCreatorImage(
  deps: PhotoDeps,
  kind: CreatorImageKind,
  file: Blob | null,
  mobile: Blob | null = null,
): Promise<ImageResult> {
  const denied = photoGate(deps.viewer, IMAGE_LABEL[kind]);
  if (denied) return denied;
  if (!file) return { ok: false, status: 400, message: "사진 파일을 선택해 주세요." };
  if (mobile && kind !== "background") return { ok: false, status: 400, message: "사진은 한 장만 올릴 수 있습니다." };
  const processed = await reencodePhoto(new Uint8Array(await file.arrayBuffer()), SIZE[kind]);
  if (!processed.ok) return { ok: false, status: 400, message: PHOTO_PROBLEM_MESSAGE[processed.problem] };
  const pair = mobile ? await reencodePhoto(new Uint8Array(await mobile.arrayBuffer()), SIZE[kind]) : null;
  if (pair && !pair.ok) return { ok: false, status: 400, message: PHOTO_PROBLEM_MESSAGE[pair.problem] };

  const userId = deps.viewer!.userId;
  const prefix = pair ? "bgm-" : FILE_PREFIX[kind];
  const r = await uploadVersioned(deps.admin, processed.webp, {
    what: IMAGE_LABEL[kind],
    next: () => deps.admin.rpc("creator_image_next", { p_profile_id: userId, p_kind: kind }),
    pathOf: (creatorId, version) => `${creatorId}/${prefix}${version}.webp`,
    attach: (version) =>
      deps.admin.rpc("set_creator_image", pair ? { p_profile_id: userId, p_kind: kind, p_version: version, p_pair: true } : { p_profile_id: userId, p_kind: kind, p_version: version }),
    // 짝 경로 규칙은 한 곳(backgroundMobilePath) — 화면·탈퇴 지우기와 같은 함수를 쓴다(2026-12-06 code-reviewer)
    companion: pair ? { pathOf: pairPathOf, bytes: pair.webp } : undefined,
  }, deps.now);
  if (!r.ok) return r;
  const after = readAttached(r.attached);
  await removeOld(deps, after.oldPath);
  return { ok: true, path: r.path, previewPick: after.previewPick };
}

export async function removeCreatorImage(deps: PhotoDeps, kind: CreatorImageKind): Promise<ImageResult> {
  const denied = photoGate(deps.viewer, IMAGE_LABEL[kind]);
  if (denied) return denied;
  const set = await deps.admin.rpc("set_creator_image", { p_profile_id: deps.viewer!.userId, p_kind: kind, p_version: null });
  if (set.error) {
    if (set.error.code === "P0002") return NO_CREATOR;
    throw new Error(`${IMAGE_LABEL[kind]}을 지우지 못했다: ${set.error.code}`);
  }
  const after = readAttached(set.data);
  await removeOld(deps, after.oldPath);
  return { ok: true, path: null, previewPick: after.previewPick };
}

/** 주소로 들어온 사진 종류 — 두 값 밖이면 null. */
export function parseImageKind(raw: string): CreatorImageKind | null {
  return raw === "background" || raw === "symbol" ? raw : null;
}
