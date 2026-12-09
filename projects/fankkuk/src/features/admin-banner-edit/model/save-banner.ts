import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { z } from "zod";
import { BANNER_BUCKET, BANNER_FRAME, BANNER_SLOTS, bannerRatioOk, type BannerSlot } from "@/entities/banner/model/banner";
import { readAdminAccess } from "@/entities/session/api/read-admin-access";
import { MESSAGE_NOT_FOUND, pgErrorReply } from "@/shared/lib/http/pg-error-reply";
import type { JsonReply } from "@/shared/lib/http/private-json";
import { PHOTO_MAX_PIXELS } from "@/shared/lib/image/photo-limits";
import { reencodePhoto } from "@/shared/lib/image/reencode-photo";
import { BANNER_IMAGE_MAX_BYTES, BANNER_IMAGE_MESSAGE, BANNER_RATIO_MESSAGE } from "./banner-image";
import { bannerInputProblem } from "./banner-input";
import { BANNER_MESSAGES } from "./banner-messages";

// 광고 배너 만들기·고치기·그림 바꾸기·순서·내리기 (docs/specs/banners.md INV-Y1·Y3·Y4·Y6·Y8·Y10·Y11). 운영자(대표·직원)면 누구나 한다.
// - INV-Y1: 운영자 확인을 맨 먼저 한다(올린 파일을 열기 전에). 아니면 404. DB 함수도 같은 토큰의 사람으로 다시 판정한다.
// - DB 쓰기는 로그인한 운영자의 세션 클라이언트로 — 기록(INV-Y10)에 그 사람이 남는다. 저장소 쓰기만 서버의 비밀 키로(INV-Y4 —
//   저장소에 화면 쪽 키의 쓰기 정책이 없다).
// - INV-Y6: 글은 「그림 속 글자」 한 칸(1~200자)만 받는다(입력 꼴이 strict 라 제목·설명을 보내면 거부).
//   INV-Y6·Y3·Y2: 그림 속 글자·링크·기간을 여기서 먼저 보고(그림을 열기 전에), DB 가 다시 본다.
// - INV-Y11: 자리는 만들 때만 받는다. 고칠 때는 DB 에 저장된 자리로 그림 비율을 본다(화면이 보낸 자리를 믿지 않는다).
// - INV-Y4: 그림은 열어 보고(PNG·JPG, 5MB) 자리 비율(큰 배너 3:1 · 옆 세로 916:1717, 어긋남 2% 까지)이 아니면 거부한다 — 잘라 맞추지 않는다.
//   맞으면 사진 정보를 지우고 자리 크기(1760×587 · 458×859)로 다시 그려 WebP 로만 저장한다. 이름은 서버가 정한다 —
//   b- + 짐작할 수 없는 32자(crypto 난수). 그림 검사는 DB 를 바꾸기 전에 끝낸다 — 거부되면 배너는 그대로다.
//   고칠 때 그림을 바꾸면 새 그림을 먼저 올린 뒤 링크·기간·그림을 DB 함수 하나(admin_edit_banner_with_image)로 함께 바꾼다.
//   그림을 바꾸면 옛 파일을, 내리면 그 파일을 지운다. 지우기가 실패하면 기록만 남긴다(이름을 짐작할 수 없어 열리지 않는다).

export type BannerDeps = { session: Pick<SupabaseClient, "rpc">; storage: Pick<SupabaseClient["storage"], "from"> };

const NOT_FOUND: JsonReply = { status: 404, body: { message: MESSAGE_NOT_FOUND } };

const inputShape = z
  .object({
    id: z.string().uuid().nullable(),
    /** 만들 때만 — 고칠 때는 null(자리는 바꾸지 않는다) */
    slot: z.enum(BANNER_SLOTS).nullable(),
    altText: z.string().transform((v) => v.trim()),
    // 누르면 가는 곳은 선택 칸 — 비우거나 빈칸만이면 링크 없음(null, INV-Y3 2026-12-09)
    link: z
      .string()
      .nullable()
      .transform((v) => (v === null || v.trim() === "" ? null : v.trim())),
    isAd: z.boolean(),
    startsOn: z.string(),
    endsOn: z.string().nullable(),
  })
  .strict();

export type BannerInput = z.input<typeof inputShape>;

/** 운영자가 아니면 404 응답, 맞으면 null. 라우트가 본문(파일)을 읽기 전에 부른다. */
export async function bannerGate(session: Pick<SupabaseClient, "rpc">): Promise<JsonReply | null> {
  return (await readAdminAccess(session)) === "not_found" ? NOT_FOUND : null;
}

function newImagePath(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `b-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}.webp`;
}

async function removeFiles(deps: BannerDeps, paths: readonly string[]): Promise<void> {
  if (paths.length === 0) return;
  const r = await deps.storage.from(BANNER_BUCKET).remove([...paths]);
  if (r.error) console.error("banner: 그림 파일을 지우지 못했다", r.error.name);
}

/** 사진 방향을 바로잡은 뒤의 가로·세로. 열 수 없거나 받는 형식이 아니면 null — 그 판단은 다시 그리기(reencodePhoto)가 한다 */
async function uprightSize(bytes: Uint8Array): Promise<{ width: number; height: number } | null> {
  try {
    const meta = await sharp(bytes, { limitInputPixels: PHOTO_MAX_PIXELS, failOn: "error" }).metadata();
    if (!meta.width || !meta.height || (meta.format !== "jpeg" && meta.format !== "png")) return null;
    const turned = (meta.orientation ?? 1) >= 5; // 5~8 은 90도 돌린 사진
    return turned ? { width: meta.height, height: meta.width } : { width: meta.width, height: meta.height };
  } catch {
    return null;
  }
}

/** 그림을 열어 보고 자리 비율을 확인한 뒤 자리 크기로 다시 그린다. 실패면 400 응답 */
async function processImage(image: Blob, slot: BannerSlot): Promise<{ ok: true; webp: Buffer } | { ok: false; reply: JsonReply }> {
  const fail = (message: string): { ok: false; reply: JsonReply } => ({ ok: false, reply: { status: 400, body: { message, field: "image" } } });
  if (image.size > BANNER_IMAGE_MAX_BYTES) return fail(BANNER_IMAGE_MESSAGE.too_large_file);
  const bytes = new Uint8Array(await image.arrayBuffer());
  const size = await uprightSize(bytes);
  if (size && !bannerRatioOk(slot, size.width, size.height)) return fail(BANNER_RATIO_MESSAGE[slot]);
  const { width, height } = BANNER_FRAME[slot];
  const r = await reencodePhoto(bytes, { kind: "exact", width, height }, { maxBytes: BANNER_IMAGE_MAX_BYTES, formats: ["jpeg", "png"] });
  return r.ok ? { ok: true, webp: r.webp } : fail(BANNER_IMAGE_MESSAGE[r.problem]);
}

async function upload(deps: BannerDeps, webp: Buffer): Promise<string> {
  const path = newImagePath();
  const r = await deps.storage.from(BANNER_BUCKET).upload(path, webp, { contentType: "image/webp", upsert: false, cacheControl: "31536000" });
  if (r.error) throw new Error(`배너 그림을 올리지 못했다: ${r.error.name}`);
  return path;
}

/** 고칠 배너의 저장된 자리 — 운영자 목록에서 읽는다. 없으면 null */
async function storedSlot(session: Pick<SupabaseClient, "rpc">, id: string): Promise<BannerSlot | null> {
  const { data, error } = await session.rpc("admin_banners");
  if (error) throw new Error(`배너 목록을 읽지 못했다: ${error.code}`);
  const row = Array.isArray(data) ? (data as { id?: unknown; slot?: unknown }[]).find((r) => r.id === id) : undefined;
  return row && (row.slot === "main" || row.slot === "side") ? row.slot : null;
}

/** 만들기(id null — 자리·그림 필수) · 고치기(id — 자리는 그대로, 그림은 고를 때만 바꾼다). */
export async function saveBanner(deps: BannerDeps, input: unknown, image: Blob | null): Promise<JsonReply> {
  const denied = await bannerGate(deps.session);
  if (denied) return denied;
  const shaped = inputShape.safeParse(input);
  if (!shaped.success) return { status: 400, body: { message: BANNER_MESSAGES.failed } };
  const v = shaped.data;
  if (v.id === null && v.slot === null) return { status: 400, body: { message: BANNER_MESSAGES.slot, field: "slot" } };
  if (v.id !== null && v.slot !== null) return { status: 400, body: { message: BANNER_MESSAGES.failed } }; // 자리는 고치지 않는다(INV-Y11)
  const problem = bannerInputProblem(v);
  if (problem) return { status: 400, body: problem };
  if (v.id === null && !image) return { status: 400, body: { message: BANNER_IMAGE_MESSAGE.empty, field: "image" } };

  const fields = { p_alt_text: v.altText, p_link: v.link, p_is_ad: v.isAd, p_starts_on: v.startsOn, p_ends_on: v.endsOn };

  if (v.id === null) {
    const slot = v.slot!;
    // 그림 검사는 DB 를 바꾸기 전에 — 거부되면 배너는 그대로
    const processed = await processImage(image!, slot);
    if (!processed.ok) return processed.reply;
    const path = await upload(deps, processed.webp);
    const { data, error } = await deps.session.rpc("admin_create_banner", { p_slot: slot, ...fields, p_image_path: path });
    if (error) {
      await removeFiles(deps, [path]);
      return pgErrorReply(error.code, BANNER_MESSAGES);
    }
    return { status: 200, body: { ok: true, id: typeof data === "string" ? data : null } };
  }

  if (!image) {
    const saved = await deps.session.rpc("admin_edit_banner", { p_id: v.id, ...fields });
    if (saved.error) return pgErrorReply(saved.error.code, BANNER_MESSAGES);
    return { status: 200, body: { ok: true, id: v.id } };
  }
  // 그림 비율은 저장된 자리로 본다. 그림을 먼저 올리고, 글·링크·기간·그림을 DB 함수 하나로 한 번에 바꾼다 — 어디서 실패해도 반쯤 저장된 배너가 남지 않는다
  const slot = await storedSlot(deps.session, v.id);
  if (!slot) return NOT_FOUND;
  const processed = await processImage(image, slot);
  if (!processed.ok) return processed.reply;
  const path = await upload(deps, processed.webp);
  const swapped = await deps.session.rpc("admin_edit_banner_with_image", { p_id: v.id, ...fields, p_image_path: path });
  if (swapped.error) {
    await removeFiles(deps, [path]);
    return pgErrorReply(swapped.error.code, BANNER_MESSAGES);
  }
  if (typeof swapped.data === "string") await removeFiles(deps, [swapped.data]);
  return { status: 200, body: { ok: true, id: v.id } };
}

const idShape = z.object({ id: z.string().uuid() }).strict();

/** 내리기 — 배너를 지우고 그 그림 파일도 지운다. 기록은 DB 가 남긴다. */
export async function removeBanner(deps: BannerDeps, body: unknown): Promise<JsonReply> {
  const denied = await bannerGate(deps.session);
  if (denied) return denied;
  const shaped = idShape.safeParse(body);
  if (!shaped.success) return NOT_FOUND;
  const { data, error } = await deps.session.rpc("admin_remove_banner", { p_id: shaped.data.id });
  if (error) return pgErrorReply(error.code, BANNER_MESSAGES);
  if (typeof data === "string") await removeFiles(deps, [data]);
  return { status: 200, body: { ok: true } };
}

const orderShape = z
  .object({ slot: z.enum(BANNER_SLOTS), ids: z.array(z.string().uuid()).min(1).max(200) })
  .strict()
  .refine((v) => new Set(v.ids).size === v.ids.length);

/** 순서 정하기 — 한 자리 안에서, 받은 id 순서대로 1, 2, 3 … (INV-Y8). 다른 자리 배너가 섞이면 DB 가 거부한다 */
export async function orderBanners(session: Pick<SupabaseClient, "rpc">, body: unknown): Promise<JsonReply> {
  const denied = await bannerGate(session);
  if (denied) return denied;
  const shaped = orderShape.safeParse(body);
  if (!shaped.success) return { status: 400, body: { message: BANNER_MESSAGES.failed } };
  const { error } = await session.rpc("admin_set_banner_order", { p_slot: shaped.data.slot, p_ids: shaped.data.ids });
  if (error) return pgErrorReply(error.code, BANNER_MESSAGES);
  return { status: 200, body: { ok: true } };
}
