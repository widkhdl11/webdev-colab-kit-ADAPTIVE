// 팬 사진 이름 옮기기 — 옛 꼴 {팬 id}/p-{판}.webp · /bg-{판}.webp 를 무작위 글자가 붙은 새 꼴 {팬 id}/p-{판}-{무작위}.webp 로(my-account INV-A14 · S14d,
// 요청 req-fankkuk-20261212-5 I3). 일회용이다. 사람이 돌린다 — 순서와 확인: docs/ops/fan-photo-rename.md
//
// 한 장마다: 새 이름으로 복사 → DB 경로 바꿈(move_fan_image_path, 서버 키) → 새 파일이 있고 DB 가 새 경로를 가리키는지 확인 → 그 뒤에만 옛 파일 삭제.
// - 기본은 미리 보기(--dry-run 과 같다): 옮길 수·지울 수만 센다. 저장소·DB 를 바꾸지 않는다. --apply 일 때만 실제로 한다.
// - 다시 돌려도 결과가 같다: DB 가 이미 새 꼴이면 건너뛴다. 앞 실행이 복사만 하고 멈췄으면 그 복사본을 다시 쓴다(새로 만들지 않는다).
//   DB 는 새 꼴인데 옛 파일이 남았으면(앞 실행이 지우기 전에 멈춤) 새 파일이 있는 것을 확인하고 옛 파일만 지운다.
// - 그사이 팬이 사진을 바꿨으면(DB 경로가 옮기려던 옛 경로가 아님) 그 장은 건너뛰고 방금 만든 복사본을 지운다.
// - DB 가 가리키지 않는 옛 꼴 파일(앞서 못 지운 지난 판)은 기본으로 지우지 않고 수만 알린다(그 팬이 다음에 저장할 때 앱이 지운다).
//   --remove-unlinked 를 같이 주면 그것도 지운다 — 판 번호가 지금 판 이하인 것만(올리는 중일 수 있는 다음 판은 건드리지 않는다).
// 출력에는 팬 id 와 경로만(닉네임·사진은 찍지 않는다).
//
// 실행(projects/fankkuk 에서): node --env-file=<환경 파일> scripts/move-fan-photo-names.mjs [--apply]
// node --env-file=<환경 파일> scripts/move-fan-photo-names.mjs --apply --remove-unlinked  (지난 판 옛 파일까지)
//   환경 파일에 SUPABASE_URL · SUPABASE_SECRET_KEY(서버 키)가 있어야 한다. 마이그레이션 20261212000500 이 먼저 적용돼 있어야 한다.

import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "fan-photos";
const PREFIX = { photo: "p-", background: "bg-" };
const COLUMN = { photo: "fan_photo_path", background: "fan_bg_path" };
const TOKEN = "[0-9a-f]{32}";
const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const apply = process.argv.includes("--apply");
const removeUnlinked = process.argv.includes("--remove-unlinked");
const VERSION = { photo: "fan_photo_version", background: "fan_bg_version" };
const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error(`읽지 못한 이름: ${["SUPABASE_URL", "SUPABASE_SECRET_KEY"].filter((n) => !process.env[n]).join(" · ")} — --env-file=<파일> 을 node 뒤, 스크립트 앞에 넘긴다`);
  process.exit(2);
}
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const storage = db.storage.from(BUCKET);

/** 옛 꼴이면 판 번호, 아니면 null */
function oldVersion(kind, id, path) {
  const m = new RegExp(`^${id}/${PREFIX[kind]}([1-9][0-9]{0,8})\\.webp$`).exec(path ?? "");
  return m ? Number(m[1]) : null;
}
/** 새 꼴이면 판 번호, 아니면 null */
function newVersion(kind, id, path) {
  const m = new RegExp(`^${id}/${PREFIX[kind]}([1-9][0-9]{0,8})-${TOKEN}\\.webp$`).exec(path ?? "");
  return m ? Number(m[1]) : null;
}

async function fans() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("profiles")
      .select("id, fan_photo_path, fan_bg_path, fan_photo_version, fan_bg_version")
      .eq("role", "fan")
      .or("fan_photo_path.not.is.null,fan_bg_path.not.is.null")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`팬 목록을 읽지 못했다: ${error.code ?? error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function folderNames(id) {
  const { data, error } = await storage.list(id, { limit: 1000 });
  if (error) throw new Error(`${id} 폴더를 읽지 못했다: ${error.message}`);
  return new Set((data ?? []).map((f) => f.name));
}

async function currentPath(id, kind) {
  const { data, error } = await db.from("profiles").select(COLUMN[kind]).eq("id", id).single();
  if (error) throw new Error(`${id} 경로를 다시 읽지 못했다: ${error.code ?? error.message}`);
  return data[COLUMN[kind]];
}

const count = { move: 0, cleanup: 0, done: 0, orphans: 0, unlinkedRemoved: 0, skipped: 0, failed: 0 };

/** 옛 꼴 한 장을 옮긴다 — "ok" · "skip"(그사이 바뀜) · "fail" */
async function moveOne(id, kind, from, version, names) {
  const reuse = [...names].find((n) => new RegExp(`^${PREFIX[kind]}${version}-${TOKEN}\\.webp$`).test(n));
  const to = `${id}/${reuse ?? `${PREFIX[kind]}${version}-${randomBytes(16).toString("hex")}.webp`}`;
  const made = !reuse;
  if (made) {
    const copied = await storage.copy(from, to);
    if (copied.error) {
      console.error(`복사 실패 — ${from}: ${copied.error.message}`);
      return "fail";
    }
  }
  const moved = await db.rpc("move_fan_image_path", { p_profile_id: id, p_kind: kind, p_from: from, p_to: to });
  if (moved.error) {
    console.error(`DB 경로를 바꾸지 못했다 — ${id} ${kind}: ${moved.error.code}`);
    return "fail";
  }
  if (moved.data !== true) {
    // 그사이 사진을 바꿨다 — 옛 파일은 앱이 정리한다. 방금 만든 복사본만 지운다
    if (made) await storage.remove([to]);
    console.error(`건너뜀 — ${id} ${kind}: 그사이 사진이 바뀌었다`);
    return "skip";
  }
  // 확인: 새 파일이 있고 DB 가 새 경로를 가리킨다 — 둘 다 맞을 때만 옛 파일을 지운다
  const after = await folderNames(id);
  if (!after.has(to.slice(id.length + 1)) || (await currentPath(id, kind)) !== to) {
    console.error(`확인 실패 — ${id} ${kind}: 옛 파일을 지우지 않는다`);
    return "fail";
  }
  const removed = await storage.remove([from]);
  if (removed.error) {
    console.error(`옛 파일을 지우지 못했다 — ${from}: ${removed.error.message} (다시 돌리면 지운다)`);
    return "fail";
  }
  return "ok";
}

console.log(`대상: ${new URL(url).host} · ${apply ? "실제 실행(--apply)" : "미리 보기 — 아무것도 바꾸지 않는다"}${removeUnlinked ? " · 지난 판 옛 파일도" : ""}`);

for (const row of await fans()) {
  const names = await folderNames(row.id);
  for (const kind of ["photo", "background"]) {
    const path = row[COLUMN[kind]];
    const ov = oldVersion(kind, row.id, path);
    const nv = newVersion(kind, row.id, path);
    // 지난 판의 옛 꼴 파일(DB 가 가리키지 않음, 판이 지금 판 이하) — 세고, --remove-unlinked 면 지운다
    for (const n of names) {
      const v = oldVersion(kind, row.id, `${row.id}/${n}`);
      if (v === null || v === ov || v === nv || v > row[VERSION[kind]]) continue;
      count.orphans += 1;
      if (!apply || !removeUnlinked) continue;
      const removed = await storage.remove([`${row.id}/${n}`]);
      if (removed.error) count.failed += 1;
      else count.unlinkedRemoved += 1;
    }
    if (ov !== null) {
      count.move += 1;
      if (!apply) continue;
      const r = await moveOne(row.id, kind, path, ov, names);
      if (r === "ok") count.done += 1;
      else if (r === "skip") count.skipped += 1;
      else count.failed += 1;
      continue;
    }
    // DB 는 이미 새 꼴인데 같은 판의 옛 파일이 남았다 — 새 파일이 있을 때만 옛 파일을 지운다
    const leftover = nv !== null ? `${PREFIX[kind]}${nv}.webp` : null;
    if (leftover && names.has(leftover) && names.has(path.slice(row.id.length + 1))) {
      count.cleanup += 1;
      if (!apply) continue;
      const removed = await storage.remove([`${row.id}/${leftover}`]);
      if (removed.error) count.failed += 1;
      else count.done += 1;
    }
  }
}

console.log(`옮길 사진 ${count.move} · 옮긴 뒤 남은 옛 파일(지울 것) ${count.cleanup} · 지울 옛 파일 합계 ${count.move + count.cleanup}`);
console.log(`DB 가 가리키지 않는 지난 판 옛 파일 ${count.orphans}${removeUnlinked ? (apply ? ` · 지움 ${count.unlinkedRemoved}` : " (--apply 면 지운다)") : " (지우지 않음 — --remove-unlinked 를 주면 지운다)"}`);
if (apply) console.log(`처리 ${count.done} · 건너뜀 ${count.skipped} · 실패 ${count.failed}`);
process.exitCode = count.failed === 0 ? 0 : 1;
