import { z } from "zod";

// 운영자 「회원」 화면이 읽는 줄 (member-admin INV-MA1~MA6). DB 읽기 함수 admin_members · admin_member_detail · admin_member_keys 의 반환 칸만 받는다 —
// 주소·실명·이메일·휴대폰 칸은 반환 타입에 없고, 여기서도 정해진 칸 밖의 값은 버린다(INV-MA1). 꼴이 다른 줄이 하나라도 있으면 null.

export type MemberRole = "fan" | "creator";
export type MemberStatus = "active" | "suspended" | "withdrawn";

/** 크리에이터에만 있는 칸. 팬·탈퇴 줄은 null */
export type MemberCreatorFacts = {
  verified: boolean;
  /** 채널 확인 요청이 운영자 확인을 기다리는 중 */
  verificationWaiting: boolean;
  signatureLinked: boolean;
  /** 팬꾹 링크의 아이디 부분. 아직 없으면 null */
  linkHandle: string | null;
};

export type AdminMemberRow =
  | {
      /** suspended = 이용 정지(member-suspension) */
      status: "active" | "suspended";
      id: string;
      role: MemberRole;
      loginId: string;
      nickname: string | null;
      joinedAt: string;
      /** 대표에게만 채워진다(INV-MA2). 직원이면 늘 null */
      lastSignInAt: string | null;
      creator: MemberCreatorFacts | null;
    }
  // INV-MA4: 탈퇴 줄은 「탈퇴한 회원」 · 구분 · 탈퇴일만
  | { status: "withdrawn"; role: MemberRole; withdrawnAt: string };

export type AdminMemberDetail = {
  id: string;
  role: MemberRole;
  loginId: string;
  nickname: string | null;
  joinedAt: string;
  lastSignInAt: string | null;
  creatorId: string | null;
  creator: MemberCreatorFacts | null;
  orderCount: number;
  inquiryCount: number;
};

const role = z.enum(["fan", "creator"]);

const listRow = z.object({
  id: z.string().nullable(),
  role,
  login_id: z.string().nullable(),
  nickname: z.string().nullable(),
  joined_at: z.string().nullable(),
  last_sign_in_at: z.string().nullable(),
  status: z.enum(["active", "suspended", "withdrawn"]),
  withdrawn_at: z.string().nullable(),
  verified: z.boolean().nullable(),
  verification_waiting: z.boolean().nullable(),
  signature_linked: z.boolean().nullable(),
  link_handle: z.string().nullable(),
});

const detailRow = z.object({
  id: z.string(),
  role,
  login_id: z.string(),
  nickname: z.string().nullable(),
  joined_at: z.string(),
  last_sign_in_at: z.string().nullable(),
  creator_id: z.string().nullable(),
  verified: z.boolean().nullable(),
  verification_waiting: z.boolean().nullable(),
  signature_linked: z.boolean().nullable(),
  link_handle: z.string().nullable(),
  order_count: z.number().int(),
  inquiry_count: z.number().int(),
});

type CreatorCells = Pick<z.infer<typeof listRow>, "verified" | "verification_waiting" | "signature_linked" | "link_handle">;

function creatorFacts(r: CreatorCells): MemberCreatorFacts | null {
  if (r.verified === null || r.verification_waiting === null || r.signature_linked === null) return null;
  return { verified: r.verified, verificationWaiting: r.verification_waiting, signatureLinked: r.signature_linked, linkHandle: r.link_handle };
}

export function adminMembersFromRows(rows: unknown): AdminMemberRow[] | null {
  const parsed = z.array(listRow).safeParse(rows);
  if (!parsed.success) return null;
  const out: AdminMemberRow[] = [];
  for (const r of parsed.data) {
    if (r.status === "withdrawn") {
      if (!r.withdrawn_at) return null;
      out.push({ status: "withdrawn", role: r.role, withdrawnAt: r.withdrawn_at });
      continue;
    }
    if (!r.id || !r.login_id || !r.joined_at) return null;
    out.push({
      status: r.status,
      id: r.id,
      role: r.role,
      loginId: r.login_id,
      nickname: r.nickname,
      joinedAt: r.joined_at,
      lastSignInAt: r.last_sign_in_at,
      creator: r.role === "creator" ? creatorFacts(r) : null,
    });
  }
  return out;
}

/** 상세 한 줄. 없으면(운영자가 아님·운영자 계정·탈퇴·없는 ID) null 이 아니라 "none" */
export function adminMemberDetailFromRows(rows: unknown): AdminMemberDetail | "none" | null {
  const parsed = z.array(detailRow).max(1).safeParse(rows);
  if (!parsed.success) return null;
  const r = parsed.data[0];
  if (!r) return "none";
  return {
    id: r.id,
    role: r.role,
    loginId: r.login_id,
    nickname: r.nickname,
    joinedAt: r.joined_at,
    lastSignInAt: r.last_sign_in_at,
    creatorId: r.creator_id,
    creator: r.role === "creator" ? creatorFacts(r) : null,
    orderCount: r.order_count,
    inquiryCount: r.inquiry_count,
  };
}

// ── 거르기·찾기 (INV-MA1) ─────────────────────────────

/** 목록 위 탭 — 구분 · 상태 · 채널 확인 대기를 한 줄로 고른다 */
export const MEMBER_VIEWS = [
  { key: "all", label: "전체" },
  { key: "fan", label: "팬" },
  { key: "creator", label: "크리에이터" },
  { key: "waiting", label: "채널 확인 대기" },
  { key: "suspended", label: "이용 정지" },
  { key: "withdrawn", label: "탈퇴" },
] as const;
export type MemberView = (typeof MEMBER_VIEWS)[number]["key"];

export type MemberFilter = { view: MemberView; from: string | null; to: string | null; query: string };

export const MEMBER_QUERY_MAX = 40;
const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

type SearchValue = string | string[] | undefined;
const one = (v: SearchValue): string => (Array.isArray(v) ? (v[0] ?? "") : (v ?? ""));

function dateOf(v: SearchValue): string | null {
  const s = one(v);
  if (!DATE_SHAPE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

/** 주소의 거르기 값(믿지 않는 값)을 정해진 꼴로. 모르는 탭은 「전체」, 날짜 꼴이 아니면 그 칸은 없음, 찾기 글은 앞뒤 공백을 지우고 40자까지 */
export function memberFilterOf(params: Record<string, SearchValue>): MemberFilter {
  const v = one(params.view);
  const view = MEMBER_VIEWS.some((x) => x.key === v) ? (v as MemberView) : "all";
  return { view, from: dateOf(params.from), to: dateOf(params.to), query: one(params.q).trim().slice(0, MEMBER_QUERY_MAX) };
}

/** DB 읽기 함수 인자 */
export function memberRpcArgs(f: MemberFilter) {
  const withdrawn = f.view === "withdrawn";
  return {
    p_role: f.view === "fan" || f.view === "creator" ? f.view : f.view === "waiting" ? "creator" : null,
    p_status: withdrawn ? "withdrawn" : f.view === "suspended" ? "suspended" : "active",
    p_joined_from: withdrawn ? null : f.from,
    p_joined_to: withdrawn ? null : f.to,
    p_waiting_only: f.view === "waiting",
    p_query: f.query === "" ? null : f.query,
  };
}

/** 탭 주소 — 지금의 가입일·찾기는 그대로 둔다(탈퇴 탭은 가입일 칸이 없다) */
export function memberViewHref(f: MemberFilter, view: MemberView): string {
  const p = new URLSearchParams();
  if (view !== "all") p.set("view", view);
  if (view !== "withdrawn") {
    if (f.from) p.set("from", f.from);
    if (f.to) p.set("to", f.to);
  }
  if (f.query) p.set("q", f.query);
  const s = p.toString();
  return s ? `/admin/members?${s}` : "/admin/members";
}

// ── 회원 ID 꼴 (INV-MA6) ─────────────────────────────

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isMemberId(raw: string): boolean {
  return UUID_SHAPE.test(raw);
}

/**
 * 결제·환불, 1:1 문의 화면의 `?member=` 값. 없으면 "none"(거르기 없음), ID 꼴이면 그 ID, 그 밖의 값(abc·여러 개)은 "invalid" —
 * 거르기 없음으로 보지 않고 빈 결과로 보인다.
 */
export function memberParamOf(v: SearchValue): { kind: "none" } | { kind: "member"; id: string } | { kind: "invalid" } {
  if (v === undefined) return { kind: "none" };
  if (Array.isArray(v) || !isMemberId(v)) return { kind: "invalid" };
  return { kind: "member", id: v.toLowerCase() };
}

/**
 * `?member=` 값에 따라 보일 줄 — 없으면 전부, ID 꼴이면 그 회원 것만(keep), 그 밖의 값은 0건(INV-MA6: 거르기 없음으로 떨어지지 않는다).
 * 결제·환불과 1:1 문의 화면이 같이 쓴다.
 */
export function rowsForMember<T>(param: ReturnType<typeof memberParamOf>, rows: readonly T[], keep: (row: T) => boolean): readonly T[] {
  if (param.kind === "none") return rows;
  if (param.kind === "invalid") return [];
  return rows.filter(keep);
}

// ── 회원으로 거르기의 열쇠 (INV-MA6) ────────────────────

export type MemberKeyKind = "gift" | "box" | "revgift" | "revgift_box" | "toss" | "inquiry";
export type MemberKeys = Readonly<Record<MemberKeyKind, ReadonlySet<string>>>;

export const EMPTY_MEMBER_KEYS: MemberKeys = {
  gift: new Set(),
  box: new Set(),
  revgift: new Set(),
  revgift_box: new Set(),
  toss: new Set(),
  inquiry: new Set(),
};

const keyRow = z.object({ kind: z.enum(["gift", "box", "revgift", "revgift_box", "toss", "inquiry"]), key: z.string() });

export function memberKeysFromRows(rows: unknown): MemberKeys | null {
  const parsed = z.array(keyRow).safeParse(rows);
  if (!parsed.success) return null;
  const sets: Record<MemberKeyKind, Set<string>> = { gift: new Set(), box: new Set(), revgift: new Set(), revgift_box: new Set(), toss: new Set(), inquiry: new Set() };
  for (const r of parsed.data) sets[r.kind].add(r.key);
  return sets;
}

/** 결제·환불 목록 한 줄(단위 종류·ID)이 그 회원의 것인가. 상자 환불 줄의 ID 는 상자 ID 다 */
export function memberOwnsPaymentUnit(keys: MemberKeys, unitKind: "gift" | "gift_box" | "revgift" | "revgift_box", unitId: string): boolean {
  if (unitKind === "gift_box") return keys.box.has(unitId);
  return keys[unitKind].has(unitId);
}
