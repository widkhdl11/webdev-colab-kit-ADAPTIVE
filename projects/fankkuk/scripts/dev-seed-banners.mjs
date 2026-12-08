// 개발용 배너 넣기 — 로컬 전용 (docs/specs/banners.md, 2026-12-08 메인 배너 관리자 이관).
// public/images/banners 의 그림(큰 배너 main-01~06, 옆 세로 배너 side-01~04)을 로컬 저장소 banner-images 에 b-<32자>.webp 이름으로 올리고
// 로컬 DB 배너 표에 「오늘부터 계속」으로 넣는다. 대체 글(그림 속 글자)은 옛 코드 고정 장 목록(main-banners.ts)의 문구 그대로다.
// main-07(하루 광고 예시)은 넣지 않는다. 옆 세로 배너 넷은 「크리에이터 광고」로 넣는다(그림이 광고 예시다).
// 운영 DB 에 넣는 길이 되지 않게: supabase status 의 API 주소와 앱 설정(.env.local)의 SUPABASE_URL 이 둘 다 로컬(127.0.0.1·localhost)이 아니면 거부한다.
// DB 는 로컬 DB 컨테이너(supabase_db_fankkuk)에 소유자로 직접 넣는다(운영자 함수는 로그인 토큰이 있어야 해서). 기록 표에는 남기지 않는다.
// 같은 그림 속 글자의 배너가 이미 있으면 그 장은 건너뛴다 — 두 번 돌려도 겹치지 않는다.
// 실행: node scripts/dev-seed-banners.mjs   (projects/fankkuk 에서)

import { execFileSync, execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import sharp from "sharp";

const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/;
const OPERATOR_ID = "00000000-0000-4000-a000-000000000021"; // seed.sql 의 대표 운영자
const BUCKET = "banner-images";
const FRAME = { main: { width: 1760, height: 587 }, side: { width: 458, height: 859 } };

const BANNERS = [
  { slot: "main", file: "main/main-01-private-address.webp", link: "/about", isAd: false, alt: "팬꾹. 주소는 비공개로, 마음은 가까이. 서로 주소를 공개하지 않고 선물을 주고받아요. 팬꾹 알아보기" },
  { slot: "main", file: "main/main-02-creator-link.webp", link: "/signup", isAd: false, alt: "팬꾹. 팬 선물 받을 곳, 링크 하나로 알려요. 채널에 내 팬꾹 링크를 걸어 주세요. 크리에이터로 시작하기" },
  { slot: "main", file: "main/main-03-fan-gift.webp", link: "/creators", isAd: false, alt: "팬꾹. 좋아하는 크리에이터에게, 선물로 전하는 응원. 받는 분의 주소를 몰라도 팬꾹으로 보낼 수 있어요. 크리에이터 찾기" },
  { slot: "main", file: "main/main-04-gift-approval.webp", link: "/guide/creator", isAd: false, alt: "팬꾹. 어떤 선물인지 보고, 받을지 결정하세요. 카카오톡 인증으로 승인한 선물만 전달해요. 선물 받는 방법" },
  { slot: "main", file: "main/main-05-gifts-for-fans.webp", link: "/fan-send", isAd: false, alt: "팬꾹. 고마운 팬들에게도, 선물로 마음을 전해요. 한 번에 보내 주시면 팬꾹이 나눠 보내 드려요. 팬에게 보내기 알아보기" },
  { slot: "main", file: "main/main-06-photo-gift.webp", link: "/guide/fan", isAd: false, alt: "팬꾹. 정성껏 고른 선물, 팬꾹이 전해 드려요. 좋아하는 크리에이터에게 보내는 따뜻한 마음. 선물 보내는 방법" },
  { slot: "side", file: "side/side-01-raon.webp", link: "/creators", isAd: true, alt: "광고. 라온, 오늘부터 같이 놀아요. 첫 방송. 라온 만나러 가기" },
  { slot: "side", file: "side/side-02-momo.webp", link: "/creators", isAd: true, alt: "광고. 오늘은 모모 생일! 함께 축하해요. 생일 방송 보러 가기" },
  { slot: "side", file: "side/side-03-iseo.webp", link: "/creators", isAd: true, alt: "광고. 잠들기 전, 한 곡 어때요? 이서 노래 방송. 노래 들으러 가기" },
  { slot: "side", file: "side/side-04-duri.webp", link: "/creators", isAd: true, alt: "광고. 두리, 오늘도 같이 한 판! 게임 방송 보러 가기" },
];

function refuse(message) {
  console.error(`거부: ${message}`);
  process.exit(1);
}

// 1) 앱 설정이 로컬 DB 를 보는지 — SUPABASE_URL 이름 하나만 읽고 값은 출력하지 않는다
const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const appUrl = /^SUPABASE_URL="?([^"\r\n]*)"?/m.exec(env)?.[1] ?? process.env.SUPABASE_URL ?? "";
if (!LOCAL.test(appUrl)) refuse("앱의 SUPABASE_URL 이 로컬 Supabase 가 아니다 — 로컬 DB 에만 개발용 배너를 넣는다");

// 2) 올릴 곳과 키 — supabase status 가 알려 주는 로컬 기본값(통합 시험과 같은 방법)
let status;
try {
  status = execSync("npx supabase status --output env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
} catch {
  refuse("로컬 Supabase 가 켜져 있지 않다 (npx supabase start)");
}
const values = Object.fromEntries(
  status
    .split(/\r?\n/)
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const apiUrl = (values.API_URL ?? "").replace(/\/$/, "");
const serviceKey = values.SERVICE_ROLE_KEY ?? "";
if (!LOCAL.test(apiUrl) || !serviceKey) refuse("supabase status 의 API 주소가 로컬이 아니거나 키가 없다");

function psql(sql) {
  return execFileSync("docker", ["exec", "-i", "supabase_db_fankkuk", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-c", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
const q = (s) => `'${String(s).replaceAll("'", "''")}'`;

let added = 0;
for (const b of BANNERS) {
  if (psql(`select count(*) from public.banners where alt_text = ${q(b.alt)}`) !== "0") {
    console.log(`건너뜀(이미 있음): ${b.file}`);
    continue;
  }
  // 사진 정보 없이 자리 크기로 다시 그린다(서버 저장 경로와 같은 결과물)
  const { width, height } = FRAME[b.slot];
  const webp = await sharp(`public/images/banners/${b.file}`).resize(width, height, { fit: "fill" }).webp({ quality: 86 }).toBuffer();
  const path = `b-${randomBytes(16).toString("hex")}.webp`;
  const up = await fetch(`${apiUrl}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": "image/webp", "Cache-Control": "31536000", "x-upsert": "false" },
    body: webp,
  });
  if (!up.ok) refuse(`그림을 올리지 못했다 (${up.status}): ${b.file}`);
  psql(`insert into public.banners (slot, alt_text, link, is_ad, starts_on, ends_on, sort_order, image_path, created_by, updated_by)
    values (${q(b.slot)}, ${q(b.alt)}, ${q(b.link)}, ${b.isAd}, public.banner_korea_date(now()), null,
      coalesce((select max(sort_order) from public.banners where slot = ${q(b.slot)}), 0) + 1, ${q(path)}, '${OPERATOR_ID}', '${OPERATOR_ID}')`);
  added += 1;
  console.log(`넣음: ${b.slot} ${b.file}`);
}
console.log(`끝 — 새로 넣은 배너 ${added}장. 관리자 「광고 배너」 화면과 /home·/creators 에서 보인다.`);
