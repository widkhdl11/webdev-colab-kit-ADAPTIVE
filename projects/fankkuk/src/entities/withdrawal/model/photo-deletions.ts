// 탈퇴한 계정의 사진 지우기 (my-account INV-A15). 탈퇴 처리(DB)가 지울 사진을 「지울 사진」 표에 같은 처리로 넣어 두고,
// 서버는 저장소에서 지운 뒤에만 그 줄을 지운다 — 저장소 지우기가 실패하면 줄이 남아 매일 도는 작업이 다시 지운다.
// 대표용 탈퇴·본인 탈퇴(INV-A17)·매일 작업이 같이 쓴다.

export type PhotoBucket = "fan-photos" | "creator-photos";
export type PhotoBatch = { bucket: PhotoBucket; paths: string[] };

export type PhotoStore = {
  /** 저장소에서 지운다. 실패하면 false */
  remove(bucket: PhotoBucket, paths: string[]): Promise<boolean>;
  /** 「지울 사진」 표에서 그 줄을 지운다. 실패하면 false(다음 날 다시 지운다 — 이미 없는 파일 지우기는 성공으로 끝난다) */
  forget(bucket: PhotoBucket, paths: string[]): Promise<boolean>;
};

/** 크리에이터 배경사진(PC) {ID}/bgm-{판}.webp 의 모바일 짝 {ID}/bgm-{판}-m.webp — DB 는 PC 경로 하나만 알고 짝은 파일 이름으로 정해진다
 *  (creator-link INV-E9, 2026-12-06). 꼴의 정본은 entities/creator/model/link-images 의 backgroundMobilePath — 같은 레이어끼리는 불러오지 않으므로 둘이 같은지는
 *  위 레이어 시험(features/creator-photo/model/save-creator-image.test.ts)이 본다. */
const CREATOR_BG_PAIR = /^([0-9a-f-]{1,36})\/bgm-([1-9][0-9]{0,8})\.webp$/;

/** 저장소에서 지울 실제 파일 — 크리에이터 배경사진은 모바일 짝 파일도 같이 지운다(표에는 PC 경로 한 줄만 있다) */
export function filesToRemove(bucket: PhotoBucket, paths: string[]): string[] {
  if (bucket !== "creator-photos") return paths;
  return paths.flatMap((p) => {
    const m = CREATOR_BG_PAIR.exec(p);
    return m ? [p, `${m[1]}/bgm-${m[2]}-m.webp`] : [p];
  });
}

/** 묶음마다 저장소에서 지우고, 지운 묶음만 표에서 지운다. 모두 지웠으면 true */
export async function removeAndForget(store: PhotoStore, batches: PhotoBatch[]): Promise<boolean> {
  let allDone = true;
  for (const { bucket, paths } of batches) {
    if (paths.length === 0) continue;
    const removed = await store.remove(bucket, filesToRemove(bucket, paths)).catch(() => false);
    if (!removed) {
      allDone = false;
      continue;
    }
    if (!(await store.forget(bucket, paths).catch(() => false))) allDone = false;
  }
  return allDone;
}

/** 탈퇴 처리가 돌려준 경로(팬 사진·크리에이터 사진)를 저장소 묶음으로 */
export function batchesOf(paths: { fan: string[]; creator: string[] }): PhotoBatch[] {
  return [
    { bucket: "fan-photos", paths: paths.fan },
    { bucket: "creator-photos", paths: paths.creator },
  ];
}

/** 표에 남은 줄(저장소·경로)을 저장소 묶음으로 */
export function groupRows(rows: { bucket: string; path: string }[]): PhotoBatch[] {
  const byBucket = new Map<PhotoBucket, string[]>();
  for (const r of rows) {
    if (r.bucket !== "fan-photos" && r.bucket !== "creator-photos") continue;
    byBucket.set(r.bucket, [...(byBucket.get(r.bucket) ?? []), r.path]);
  }
  return [...byBucket].map(([bucket, paths]) => ({ bucket, paths }));
}
