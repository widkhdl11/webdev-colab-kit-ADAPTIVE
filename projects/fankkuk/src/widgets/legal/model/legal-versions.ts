import { TERMS_VERSIONS } from "@/features/signup/model/signup-input";
import { TO_FILL, type LegalDoc } from "./legal-doc";
import { PRIVACY_2026_11_11 } from "./privacy-2026-11-11";
import { PRIVACY_2026_12_05 } from "./privacy-2026-12-05";
import { PRIVACY_2026_12_09 } from "./privacy-2026-12-09";
import { TERMS_2026_10_01 } from "./terms-2026-10-01";

// 약관·개인정보처리방침·환불 규정의 버전과 시행일. 약관을 바꿀 때 하는 일:
//   1. 지금 글을 ARCHIVE 에 그대로 옮겨 적는다(그때의 요금 숫자까지 글자로 굳힌 LegalDoc).
//   2. CURRENT 의 version·effectiveDate 를 새 값으로 바꾼다. 가입 동의 기록의 버전(TERMS_VERSIONS)도 같은 값으로.
//   3. 시행 7일 전(회원에게 불리하면 30일 전)부터 공지사항에 올린다(약관 제3조).
// effectiveDate 가 비어 있으면 화면에 「(출시 전 기재)」가 보인다.

export type VersionedKind = "terms" | "privacy" | "refund";

export type LegalVersion = { version: string; effectiveDate: string };

export type ArchivedDoc = LegalVersion & { doc: LegalDoc };

// 세 문서 모두 카드사 심사 전에 시행일을 2026-10-24 로 당겼다(사용자 지시).
// 개인정보처리방침은 2026-11-11 판 — 크리에이터 이름 통합(11-10)으로 수집 항목에서 공개 이름·채널 이름을 뺐다. 수집 항목을 줄이기만 해 다시 동의받지 않는다(사용자 결정 11-11).
// 출시 전(운영 가입을 받지 않음)이라 이전 판을 ARCHIVE 에 옮기지 않았다 — 그 판에 동의한 회원이 없다.
// 이용약관 2026-12-05 판(공지 2026-12-05, 시행 2026-12-12) — 제6조 본인 채널 인증: 채널 인증 전 크리에이터도 찾기에 표시, 선물은 채널 인증 뒤(DECISIONS 2026-12-04 — 오후에 「인증 전에도 선물」을 바꿈). 공지는 사용자가 문안 확인 뒤 올린다.
//   2026-10-01 판(시행 2026-12-03)에는 가입한 회원이 있어 ARCHIVE 에 굳혀 두었다.
// 개인정보처리방침 2026-12-05 판(공지 2026-12-05, 시행 2026-12-12) — 팬마크 권리 확인 체크를 없애(2026-12-05 사용자 결정) 「권리 확인 시각」을 예전에 체크하고 올린 팬마크로 좁혔다.
//   수집 항목을 줄이기만 해 다시 동의받지 않는다(11-11 결정과 같은 기준). 2026-11-11 판에는 가입한 회원이 있어 ARCHIVE 에 굳혀 두었다.
// 개인정보처리방침 2026-12-09 판(공지 2026-12-09, 시행 2027-01-08) — 방침 13조 「회원에게 불리하게 변경되는 경우 시행일 30일 전부터 공지」(보유 기간이 늘어남).
//   사용자 「법적으로 정해져있거나 미리 공지하지 않으면 문제될 수 있는것만 1주뒤에」 — 우리 방침이 약속한 예고 기간이라 지킨다. — 선물함에서 받을 팬으로 선택되지 않은 신청의 주소를 마감 때가 아니라 첫 상자 도착이나
//   상자를 보내겠다고 한 때 + 7일에 삭제한다(revgift-box INV-GB7 Q23, 사용자 「그렇게한다」 2026-12-09). 보유 기간이 늘어 공지한다(다시 동의받지 않음 — 수집 항목·목적은 그대로).
//   2026-12-05 판(시행 2026-12-12 ~ 2027-01-07)에는 가입한 회원이 있어 ARCHIVE 에 굳혀 두었다. 운영 DB 변경(20261209000300)은 시행일 뒤에 적용한다.
// 개인정보처리방침 2026-12-12 판(공지 2026-12-12, 시행 2026-12-12 — 공지 당일 바로 시행) — 팬이 팔로우한 크리에이터에게 그 팬의 닉네임·프로필 사진·배경 사진·자기소개·가입일을 표시한다
//   (2026-12-12 사용자 「어 보여줘. 가릴 이유가 없잖아.」, 이메일·휴대폰 번호·아이디·주소·실명은 표시하지 않음). 수집 항목에 「팬 프로필」을 더했다(이미 저장하던 값 — 빈칸 메움).
//   처음에는 보이는 범위가 넓어져 불리한 변경으로 보고 30일 전 공지(방침 13조, 시행 2027-01-11)로 잡았으나, 2026-12-12 사용자 「아직 초기니까 그냥 바로 시행해 회원도 몇 없다」·「바로 시행」으로
//   공지 당일 시행으로 당겼다. 수집 항목·목적이 새로 생기지 않아 다시 동의받지 않는다. 12-09 판과 합치지 않고 따로 공지한다(카드 d3).
//   시행일은 아래 CURRENT.privacy.effectiveDate 다. 시행일을 바꾸면 팬 사진 공개 날짜(src/entities/fan/model/fan-profile-visibility.ts 와 DB 함수 fan_profile_visible_from) 도 같은 날로 같이 바꾼다 — 둘이 다르면 시행 전에 사진이 열린다(버전 이름 TERMS_VERSIONS.privacy 는 판을 가리키는 이름이라 그대로 둬도 된다).
//   2026-12-09 판(시행 예정 2027-01-08)은 시행되지 않는다 — 그 내용(선물함 주소 보유 기간)을 12-12 판이 담아 먼저 시행한다. 공지한 글이라 시행일 글자 그대로 ARCHIVE 에 굳혀 두었고,
//   더 새 판이 이미 시행 중이라 판 상태는 「이전 버전」이다(versionStatuses).
//   같은 날 공개 범위 점검(req-fankkuk-20261212-5 I4)에서 이미 하던 일인데 방침에 없던 세 곳을 이 판에 합쳤다(사용자 「한번만 더 검토하고 넣어」·「추천대로」 — 새 판을 내지 않음):
//   크리에이터 생일·기념일 수집·공개, 선물함 명세서의 팬별 「제주」·「도서」 할증 여부, 운영자 화면의 크리에이터 휴대폰 가린 번호·대표 열람. 새로 모으는 정보가 없어 다시 동의받지 않는다.
export const CURRENT: Readonly<Record<VersionedKind, LegalVersion>> = {
  terms: { version: TERMS_VERSIONS.service, effectiveDate: "2026-12-12" },
  privacy: { version: TERMS_VERSIONS.privacy, effectiveDate: "2026-12-12" },
  refund: { version: "2026-10-17", effectiveDate: "2026-10-24" },
};

/** 지난 버전 — 최신이 앞. */
export const ARCHIVE: Readonly<Record<VersionedKind, readonly ArchivedDoc[]>> = {
  terms: [{ version: "2026-10-01", effectiveDate: "2026-12-03", doc: TERMS_2026_10_01 }],
  privacy: [
    { version: "2026-12-09", effectiveDate: "2027-01-08", doc: PRIVACY_2026_12_09 },
    { version: "2026-12-05", effectiveDate: "2026-12-12", doc: PRIVACY_2026_12_05 },
    { version: "2026-11-11", effectiveDate: "2026-12-03", doc: PRIVACY_2026_11_11 },
  ],
  refund: [],
};

export const effectiveText = (v: LegalVersion) => (v.effectiveDate.trim() === "" ? TO_FILL : v.effectiveDate);

/**
 * 판의 상태 — 오늘(서울 날짜) 기준. 시행일이 지난 판 가운데 가장 최근 판이 now(지금 시행 중), 시행일이 아직 안 된 판은 upcoming(시행 예정),
 * 그보다 옛 판은 past(이전 버전) — 시행일이 아직 안 됐어도 더 새 판이 이미 시행 중이면 past 다(그 판은 시행되지 않는다. 예: 개인정보처리방침 12-09 판).
 * 시행일이 비어 있는 판(출시 전 기재)은 시행일이 지난 판으로 친다.
 * 새 판은 공지한 날부터 기본 주소(지금 글)에 보이지만(관례), 효력은 시행일부터라 이 상태로 따로 표시한다(2026-12-12 사용자 「응 고쳐」).
 */
export type VersionStatus = "now" | "upcoming" | "past";

/** current = 기본 주소(?v= 없음)로 보이는 최신 판 · viewed = 지금 보고 있는 판. */
/** neverInForce = 시행일이 오기 전에 더 새 판이 먼저 시행돼 한 번도 시행되지 않은 판(예: 개인정보처리방침 12-09 판). */
export type VersionLink = { version: string; effective: string; current: boolean; viewed: boolean; status: VersionStatus; neverInForce: boolean; href: string };

export type ResolvedLegal = { doc: LegalDoc; version: LegalVersion; current: boolean; status: VersionStatus; history: readonly VersionLink[] };

const seoulDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

/** 서울 날짜 YYYY-MM-DD. */
export const seoulToday = (now: Date = new Date()): string => seoulDate.format(now);

/** 최신이 앞인 판 목록의 상태. YYYY-MM-DD 는 글자 비교가 날짜 비교와 같다. */
export function versionStatuses(versions: readonly LegalVersion[], today: string): VersionStatus[] {
  let nowTaken = false;
  return versions.map((v) => {
    if (nowTaken) return "past";
    const d = v.effectiveDate.trim();
    if (d !== "" && d > today) return "upcoming";
    nowTaken = true;
    return "now";
  });
}

/** 최신이 앞인 판 목록에서, 더 새 판의 시행일이 이 판의 시행일보다 늦지 않으면 이 판은 한 번도 시행되지 않는다. */
export function neverInForceFlags(versions: readonly LegalVersion[]): boolean[] {
  return versions.map((v, i) => {
    const d = v.effectiveDate.trim();
    if (d === "") return false;
    return versions.slice(0, i).some((n) => {
      const nd = n.effectiveDate.trim();
      return nd !== "" && nd <= d;
    });
  });
}

/**
 * 주소의 ?v= 값으로 볼 버전을 고른다. 값이 없거나 지금 버전이면 지금 글, 지난 버전이면 그때 글, 모르는 값이면 null(404).
 * 고른 버전과 시행일은 글 맨 위 사실 칸에 붙인다. today(서울 날짜)로 판마다 상태를 붙인다.
 */
export function resolveLegal(
  kind: VersionedKind,
  path: string,
  currentDoc: LegalDoc,
  asked: string | undefined,
  current: LegalVersion = CURRENT[kind],
  archive: readonly ArchivedDoc[] = ARCHIVE[kind],
  today: string = seoulToday(),
): ResolvedLegal | null {
  const old = asked === undefined || asked === current.version ? undefined : archive.find((a) => a.version === asked);
  if (asked !== undefined && asked !== current.version && old === undefined) return null;
  const version = old ?? current;
  const statuses = versionStatuses([current, ...archive], today);
  const unused = neverInForceFlags([current, ...archive]);
  const history: VersionLink[] = [
    { version: current.version, effective: effectiveText(current), current: true, viewed: old === undefined, status: statuses[0]!, neverInForce: unused[0]!, href: path },
    ...archive.map((a, i) => ({
      version: a.version,
      effective: effectiveText(a),
      current: false,
      viewed: a === old,
      status: statuses[i + 1]!,
      neverInForce: unused[i + 1]!,
      href: `${path}?v=${encodeURIComponent(a.version)}`,
    })),
  ];
  const base = old?.doc ?? currentDoc;
  const doc: LegalDoc = {
    ...base,
    // 한 번도 시행되지 않은 판은 시행일 옆에 그 사실을 붙인다 — 미래 시행일과 「이전 버전」 알림이 앞뒤가 안 맞아 보이지 않게(2026-12-12 code-reviewer 지적).
    facts: [["버전", version.version], ["시행일", history.find((h) => h.viewed)!.neverInForce ? `${effectiveText(version)} (시행되지 않음)` : effectiveText(version)], ...base.facts.filter(([k]) => k !== "시행일" && k !== "버전")],
  };
  return { doc, version, current: old === undefined, status: history.find((h) => h.viewed)!.status, history };
}
