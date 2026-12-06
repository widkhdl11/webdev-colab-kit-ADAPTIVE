import type { CreatorImageKind } from "../model/save-creator-image";

// 브라우저에서 프로필 배경사진·팬덤 심볼을 올리거나 지운다(/api/creator/image/{background|symbol}). 저장소로 바로 올리는 길은 없다 —
// 서버가 열어 보고 다시 만든다(creator-link INV-E1·E9).
// ok = 저장됨(새 경로, 지웠으면 null) / login = 세션이 끝났다 / failed = 서버가 준 문구

export type SendImageOutcome = { kind: "ok"; path: string | null } | { kind: "login" } | { kind: "failed"; message: string };

const FALLBACK = "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.";

async function send(kind: CreatorImageKind, init: RequestInit): Promise<SendImageOutcome> {
  try {
    const res = await fetch(`/api/creator/image/${kind}`, init);
    if (res.status === 401) return { kind: "login" };
    const data = ((await res.json().catch(() => null)) ?? {}) as { path?: unknown; message?: unknown };
    if (res.ok) return { kind: "ok", path: typeof data.path === "string" ? data.path : null };
    return { kind: "failed", message: res.status < 500 && typeof data.message === "string" ? data.message : FALLBACK };
  } catch {
    return { kind: "failed", message: FALLBACK };
  }
}

/** 배경사진은 PC 구역(file)과 모바일 구역(mobile)을 함께 보낸다(photo · photo_m, creator-link INV-E9 2026-12-06) */
export function sendCreatorImage(kind: CreatorImageKind, file: File, mobile?: File): Promise<SendImageOutcome> {
  const form = new FormData();
  form.append("photo", file);
  if (mobile) form.append("photo_m", mobile);
  return send(kind, { method: "POST", body: form });
}

export function deleteCreatorImage(kind: CreatorImageKind): Promise<SendImageOutcome> {
  return send(kind, { method: "DELETE" });
}
