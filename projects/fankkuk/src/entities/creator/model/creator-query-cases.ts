// 검색 규칙 사례 표(스펙 sidebar-follow-autocomplete INV-CQ2, S2·S2b·S2c) — 같은 표를 두 쪽에 돌린다.
// ① 브라우저 쪽 규칙(matchesCreatorQuery — 크리에이터 찾기·선물 보내기 고르기): creator-query-parity.test.ts
// ② DB 자동완성 함수(suggest_creators): tests/integration/sidebar-follow-autocomplete-db.integration.test.ts — 시험용 크리에이터 한 명의 칸을 card 로 바꿔 둔 뒤 부른다.
// 한쪽 규칙만 고치면 두 시험 중 하나가 빨개진다. 사례를 더할 때는 여기에만 더한다.
//
// card 는 한 크리에이터의 검색 대상 칸이다. tags 의 앞 값은 DB 시험에서 그 크리에이터가 이미 가진 선택지 태그 자리라
// DB 시험은 tags 의 마지막 값만 직접 입력 태그로 넣는다(직접 입력 태그는 한 사람에 하나). 그래서 모든 사례의 card 는 아래 CASE_CARD 하나를 쓴다.

export type CreatorQueryCase = { label: string; query: string; match: boolean };

/** 사례 표의 크리에이터(DB 시험은 시드 크리에이터 「나무」의 칸을 이 값으로 잠시 바꾼다 — 선택지 태그 「유튜브」는 그 사람 것 그대로) */
export const CASE_CARD = {
  name: "쿠키하루",
  alias: "cookie haru",
  tags: ["유튜브", "노래방"],
  platform: "쿠키TV",
  /** 검색하지 않는 칸 — 채널 이름(creator-display-name INV-CN4) */
  channelTitle: "쿠키 라디오",
} as const;

export const CREATOR_QUERY_CASES: readonly CreatorQueryCase[] = [
  { label: "이름", query: "쿠키하루", match: true },
  { label: "이름 일부", query: "하루", match: true },
  { label: "로마자 이름(대문자)", query: "COOKIE", match: true },
  { label: "로마자 이름 안의 공백을 빼고", query: "cookieharu", match: true },
  { label: "공백 낀 이름", query: "쿠 키", match: true },
  { label: "이름과 로마자 이름에 걸친 글", query: "루co", match: true },
  { label: "로마자 이름과 태그에 걸친 글", query: "haru유튜", match: true },
  { label: "태그", query: "노래방", match: true },
  { label: "방송 플랫폼(대소문자)", query: "쿠키tv", match: true },
  { label: "U+3000(전각 공백)이 낀 검색어", query: "　쿠키", match: true },
  { label: "U+00A0(줄바꿈 없는 공백)이 낀 검색어", query: "쿠키 하루", match: true },
  { label: "탭·줄바꿈이 낀 검색어", query: "쿠\t키\n하루", match: true },
  { label: "맞지 않는 이름", query: "쿠키몬스터", match: false },
  { label: "채널 이름으로는 맞지 않는다(INV-CN4)", query: "쿠키라디오", match: false },
  { label: "% 는 글자 그대로", query: "%", match: false },
  { label: "_ 는 글자 그대로", query: "_", match: false },
  { label: "\\ 는 글자 그대로", query: "\\", match: false },
  { label: "% 가 낀 검색어", query: "쿠%하루", match: false },
];
