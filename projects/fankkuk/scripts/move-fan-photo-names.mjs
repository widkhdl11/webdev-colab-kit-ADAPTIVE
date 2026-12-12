// 팬 사진 이름 옮기기 — 옛 꼴 {팬 id}/p-{판}.webp · /bg-{판}.webp 를 무작위 글자가 붙은 새 꼴 {팬 id}/p-{판}-{무작위}.webp 로(my-account INV-A14 · S14d,
// 요청 req-fankkuk-20261212-5 I3). 일회용이다. 사람이 돌린다 — 순서와 확인: docs/ops/fan-photo-rename.md
// 경로 꼴의 정본은 src/entities/fan/model/fan-profile.ts(FAN_IMAGE_TOKEN_SHAPE · fanImagePath)다. 이 파일은 node 로 바로 돌리므로 꼴을 따로 적는다 —
// 정본이나 마이그레이션 20261212000500 의 꼴을 고치면 여기도 같이 고친다.
//
// 대상: fan-photos 저장소의 최상위 폴더 전부(서버 키로 목록, 페이지 넘김) 가운데 팬 계정의 폴더. DB 경로가 둘 다 빈 팬도 본다(옛 파일만 남았을 수 있다).
// 한 장마다: 새 이름으로 복사 → DB 경로 바꿈(move_fan_image_path, 서버 키) → 새 파일이 있고 DB 가 새 경로를 가리키는지 확인 → 그 뒤에만 옛 파일 삭제.
// - 기본은 미리 보기(--dry-run 과 같다): 옮길 수·지울 수만 센다. 저장소·DB 를 바꾸지 않는다. --apply 일 때만 실제로 한다.
// - 다시 돌려도 결과가 같다: DB 가 이미 새 꼴이면 건너뛴다. 앞 실행이 복사만 하고 멈췄으면 그 복사본을 다시 쓴다(새로 만들지 않는다).
//   DB 는 새 꼴인데 옛 파일이 남았으면(앞 실행이 지우기 전에 멈춤) 새 파일이 있는 것을 확인하고 옛 파일만 지운다.
// - 그사이 팬이 사진을 바꿨으면(DB 경로가 옮기려던 옛 경로가 아니거나, 확인 직전에 더 큰 판으로 바뀜) 그 장은 건너뛴다(skip, 실패 아님).
// - DB 가 가리키지 않는 옛 꼴 파일(앞서 못 지운 지난 판, 경로가 빈 팬의 남은 파일)은 기본으로 지우지 않고 수만 알린다.
//   --remove-unlinked 를 같이 주면 그것도 지운다 — 판 번호가 지금 판 이하인 것만(올리는 중일 수 있는 다음 판은 건드리지 않는다).
// - 팬 한 명에서 오류가 나면 실패로 세고 다음 팬으로 넘어간다. 마지막 집계 줄은 늘 찍는다.
// 출력에는 팬 id 와 경로만(닉네임·사진은 찍지 않는다).
//
// 실행(projects/fankkuk 에서): node --env-file=<환경 파일> scripts/move-fan-photo-names.mjs [--apply]
// node --env-file=<환경 파일> scripts/move-fan-photo-names.mjs --apply --remove-unlinked  (지난 판 옛 파일까지)
//   환경 파일에 SUPABASE_URL · SUPABASE_SECRET_KEY(서버 키)가 있어야 한다. 마이그레이션 20261212000500 이 먼저 적용돼 있어야 한다.

import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "fan-photos";
const KINDS = ["photo", "background"];
const PREFIX = { photo: "p-", background: "bg-" };
const COLUMN = { photo: "fan_photo_path", background: "fan_bg_path" };
const VERSION = { photo: "fan_photo_version", background: "fan_bg_version" };
const TOKEN = "[0-9a-f]{32}";
const FOLDER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// 폴더 안 파일 이름 꼴 — 한 번만 만든다
const OLD_NAME = Object.fromEntries(KINDS.map((k) => [k, new RegExp(`^${PREFIX[k]}([1-9][0-9]{0,8})\\.webp$`)]));
const NEW_NAME = Object.fromEntries(KINDS.map((k) => [k, new RegExp(`^${PREFIX[k]}([1-9][0-9]{0,8})-${TOKEN}\\.webp$`)]));
const PAGE = 1000;

const apply = process.argv.includes("--apply");
const removeUnlinked = process.argv.includes("--remove-unlinked");
const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error(`읽지 못한 이름: ${["SUPABASE_URL", "SUPABASE_SECRET_KEY"].filter((n) => !process.env[n]).join(" · ")} — --env-file=<파일> 을 node 뒤, 스크립트 앞에 넘긴다`);
  process.exit(2);
}
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const storage = db.storage.from(BUCKET);

/** 그 사람 폴더의 경로가 이 꼴이면 판 번호, 아니면 null */
function versionOf(shape, id, path) {
  if (typeof path !== "string" || !path.startsWith(`${id}/`)) return null;
  const m = shape.exec(path.slice(id.length + 1));
  return m ? Number(m[1]) : null;
}

/** 저장소 최상위 폴더 이름 전부(계정 id 꼴만) */
async function topFolders() {
  const ids = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await storage.list("", { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`저장소 폴더 목록을 읽지 못했다: ${error.message}`);
    for (const f of data ?? []) if (FOLDER.test(f.name)) ids.push(f.name);
    if ((data ?? []).length < PAGE) return ids;
  }
}

/** 폴더 이름 가운데 팬 계정인 것의 행 */
async function fanRows(ids) {
  const rows = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from("profiles")
      .select("id, fan_photo_path, fan_bg_path, fan_photo_version, fan_bg_version")
      .eq("role", "fan")
      .in("id", ids.slice(i, i + 200));
    if (error) throw new Error(`팬 목록을 읽지 못했다: ${error.code ?? error.message}`);
    rows.push(...data);
  }
  return rows.sort((a, b) => a.id.localeCompare(b.id));
}

async function folderNames(id) {
  const { data, error } = await storage.list(id, { limit: PAGE });
  if (error) throw new Error(`${id} 폴더를 읽지 못했다: ${error.message}`);
  return new Set((data ?? []).map((f) => f.name));
}

async function currentPath(id, kind) {
  const { data, error } = await db.from("profiles").select(COLUMN[kind]).eq("id", id).single();
  if (error) throw new Error(`${id} 경로를 다시 읽지 못했다: ${error.code ?? error.message}`);
  return data[COLUMN[kind]];
}

/** 파일 하나를 지운다 — 실패하면 경로와 까닭을 찍고 false */
async function removeFile(path, why) {
  const { error } = await storage.remove([path]);
  if (error) {
    console.error(`${why} 지우지 못했다 — ${path}: ${error.message}`);
    return false;
  }
  return true;
}

const count = { fans: 0, move: 0, cleanup: 0, done: 0, orphans: 0, unlinkedRemoved: 0, skipped: 0, failed: 0 };

/** 옛 꼴 한 장을 옮긴다 — "ok" · "skip"(그사이 바뀜) · "fail" */
async function moveOne(id, kind, from, version, names) {
  const reuse = [...names].find((n) => NEW_NAME[kind].exec(n)?.[1] === String(version));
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
    console.error(`DB 경로를 바꾸지 못했다 — ${id} ${kind}: ${moved.error.code} ${moved.error.message}`);
    return "fail";
  }
  if (moved.data !== true) {
    // 그사이 사진을 바꿨다 — 옛 파일은 앱이 정리한다. 방금 만든 복사본만 지운다
    if (made && !(await removeFile(to, "건너뛴 장의 복사본을"))) return "fail";
    console.error(`건너뜀 — ${id} ${kind}: 그사이 사진이 바뀌었다`);
    return "skip";
  }
  // 확인: 새 파일이 있고 DB 가 새 경로를 가리킨다 — 둘 다 맞을 때만 옛 파일을 지운다
  const now = await currentPath(id, kind);
  if (now !== to) {
    // 확인 직전에 팬이 새 꼴의 더 큰 판으로 바꿨다 — 옛 파일과 복사본은 앱의 정리(작은 판 지우기)가 치운다
    const nv = versionOf(NEW_NAME[kind], id, now);
    if (nv !== null && nv > version) {
      console.error(`건너뜀 — ${id} ${kind}: 확인 직전에 사진이 바뀌었다`);
      return "skip";
    }
    console.error(`확인 실패 — ${id} ${kind}: DB 가 새 경로를 가리키지 않는다. 옛 파일을 지우지 않는다`);
    return "fail";
  }
  if (!(await folderNames(id)).has(to.slice(id.length + 1))) {
    console.error(`확인 실패 — ${id} ${kind}: 새 파일이 없다. 옛 파일을 지우지 않는다`);
    return "fail";
  }
  return (await removeFile(from, "옛 파일을")) ? "ok" : "fail";
}

/** 팬 한 명 — 사진·배경 두 종류 */
async function handleFan(row) {
  const names = await folderNames(row.id);
  for (const kind of KINDS) {
    const path = row[COLUMN[kind]];
    const ov = versionOf(OLD_NAME[kind], row.id, path);
    const nv = versionOf(NEW_NAME[kind], row.id, path);
    // DB 가 가리키지 않는 옛 꼴 파일(지난 판, 경로가 빈 팬의 남은 파일, 판이 지금 판 이하) — 세고, --remove-unlinked 면 지운다
    for (const n of names) {
      const v = OLD_NAME[kind].exec(n) ? Number(OLD_NAME[kind].exec(n)[1]) : null;
      if (v === null || v === ov || v === nv || v > row[VERSION[kind]]) continue;
      count.orphans += 1;
      if (!apply || !removeUnlinked) continue;
      if (await removeFile(`${row.id}/${n}`, "지난 판 옛 파일을")) count.unlinkedRemoved += 1;
      else count.failed += 1;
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
      if (await removeFile(`${row.id}/${leftover}`, "옮긴 뒤 남은 옛 파일을")) count.done += 1;
      else count.failed += 1;
    }
  }
}

console.log(`대상: ${new URL(url).host} · ${apply ? "실제 실행(--apply)" : "미리 보기 — 아무것도 바꾸지 않는다"}${removeUnlinked ? " · 지난 판 옛 파일도" : ""}`);

try {
  const rows = await fanRows(await topFolders());
  count.fans = rows.length;
  for (const row of rows) {
    try {
      await handleFan(row);
    } catch (e) {
      count.failed += 1;
      console.error(`실패 — ${row.id}: ${e instanceof Error ? e.message : String(e)} (다음 팬으로 넘어간다)`);
    }
  }
} catch (e) {
  count.failed += 1;
  console.error(`대상 목록을 만들지 못했다: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  console.log(`살펴본 팬 폴더 ${count.fans} · 옮길 사진 ${count.move} · 옮긴 뒤 남은 옛 파일(지울 것) ${count.cleanup} · 지울 옛 파일 합계 ${count.move + count.cleanup}`);
  console.log(`DB 가 가리키지 않는 옛 파일 ${count.orphans}${removeUnlinked ? (apply ? ` · 지움 ${count.unlinkedRemoved}` : " (--apply 면 지운다)") : " (지우지 않음 — --remove-unlinked 를 주면 지운다)"}`);
  if (apply || count.failed > 0) console.log(`처리 ${count.done} · 건너뜀 ${count.skipped} · 실패 ${count.failed}`);
  process.exitCode = count.failed === 0 ? 0 : 1;
}
