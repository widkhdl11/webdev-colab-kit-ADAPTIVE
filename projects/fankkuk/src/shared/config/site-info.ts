import { OPERATOR_NAME } from "./site-copy";

// 사이트 하단·약관·개인정보처리방침·고객센터가 같이 읽는 사업자 정보와 운영 값.
// 사람이 출시 전에 채우는 값이다 — 빈 문자열이면 화면에 「(출시 전 기재)」 자리표시가 나온다.
// 값을 바꾸면 이 파일 하나만 고치면 된다(화면 글에 값을 직접 쓰지 않는다).

export const SITE_INFO_BLANK = "(출시 전 기재)";

export type SiteInfo = {
  /** 상호 — 새 사업자 등록 전까지는 서비스 이름(카드 d64) */
  companyName: string;
  ceoName: string;
  bizRegNo: string;
  /** 통신판매업 신고번호 — 비어 있으면 「신고 진행 중」 */
  mailOrderNo: string;
  bizAddress: string;
  supportEmail: string;
  supportPhone: string;
  supportHours: string;
  /** 호스팅 제공자 — 사이트 서버(tech-stack: Vercel) */
  hostingProvider: string;
  privacyOfficer: { name: string; title: string; contact: string };
  /** 개인정보 처리를 맡기는 곳 중 계약 전이라 이름이 없는 곳 */
  vendors: { kakaoAuth: string; alimtalk: string; mail: string; carrier: string; courierBroker: string; keyVault: string };
  /** 분실·파손 배상 한도(신고한 가액이 없을 때) — 약관 제17조. 법률 검토 전 초안 값(DECISIONS 2026-10-08 ①) */
  compensationCapKrw: number;
};

// 고객센터 연락처 — 사이트 전체의 정본. 다른 곳은 SITE_INFO.supportEmail·supportPhone 을 읽는다(2026-12-03 사용자: help@ 는 없는 주소).
const SUPPORT_EMAIL = "support@fankkuk.com";
const SUPPORT_PHONE = "0502-1931-8289";

export const SITE_INFO: SiteInfo = {
  companyName: OPERATOR_NAME, // 등록증 상호 "팬꾹"과 같은지 site-copy의 OPERATOR_NAME 확인
  ceoName: "정재원",
  bizRegNo: "260-12-03086",
  mailOrderNo: "제2026-서울강남-05946호", // 통신판매업 신고번호(2026-10-24 발급)
  bizAddress: "서울특별시 강남구 언주로134길 18, 5층 가42호 (논현동, 신승빌딩)",
  supportEmail: SUPPORT_EMAIL, // 고객센터 이메일 — 신고·문의 폼이 이 주소로 열림. 홈택스·토스에 쓴 주소와 같게
  supportPhone: SUPPORT_PHONE, // 고객센터 전화 — 050 안심번호(개인 번호는 쓰지 않는다)
  supportHours: "평일 10:00~18:00 (주말·공휴일 휴무)",
  hostingProvider: "Vercel Inc.",
  // 개인정보보호법 제31조 — 처리방침에 성명·연락처. 1인 사업자는 대표가 책임자
  privacyOfficer: { name: "정재원", title: "대표", contact: `${SUPPORT_EMAIL} · ${SUPPORT_PHONE}` },
  vendors: {
    kakaoAuth: "㈜드림시큐리티", // 전자서명 인증 중계(간편인증-API, DECISIONS 2026-10-29 (2))
    alimtalk: "솔라피 주식회사", // 알림톡·문자(인증번호) 발송 — DECISIONS 2026-10-29 (2), 상호는 솔라피 이용약관 표기(2026-12-03 사용자)
    mail: "Plus Five Five, Inc.(Resend)", // 메일 발송 — 2026-12-03 사용자 「일단 Resend로 정했다」. 상호는 Resend 이용약관의 계약 당사자 표기
    carrier: "CJ대한통운㈜", // 실제 운송사 — CJ대한통운 택배기사와 개인 계약(DECISIONS 2026-12-02 「로지아이를 쓰지 않는다」, 12-03 사용자)
    courierBroker: "", // 택배 예약 중개 업체 — 없다(로지아이 취소 12-02). 비어 있으면 처리방침에서 그 줄을 뺀다
    keyVault: "",  // 주소 키 보관처(예: "Supabase Vault", "AWS KMS") 정한 뒤
  },
  compensationCapKrw: 500_000, // 변호사 검토 후 확정
};

/** 팬꾹 공식 SNS 계정 — 첫 화면 구조화 데이터(Organization sameAs)가 읽는다. 2026-12-03 사용자 「x 계정있다」. */
export const OFFICIAL_ACCOUNTS: readonly string[] = ["https://x.com/Fankkuk"];

/** 빈 값이면 자리표시. */
export const orBlank = (value: string) => (value.trim() === "" ? SITE_INFO_BLANK : value);

/** 사이트 하단 사업자 정보 줄(전자상거래법 제10조 표시 항목). */
export function bizInfoRows(info: SiteInfo): ReadonlyArray<readonly [string, string]> {
  return [
    ["상호", orBlank(info.companyName)],
    ["대표자", orBlank(info.ceoName)],
    ["사업자등록번호", orBlank(info.bizRegNo)],
    ["통신판매업 신고번호", info.mailOrderNo.trim() === "" ? "신고 진행 중" : info.mailOrderNo],
    ["사업장 주소", orBlank(info.bizAddress)],
    ["고객센터", `${orBlank(info.supportEmail)} · ${orBlank(info.supportPhone)}`],
    ["호스팅 제공자", orBlank(info.hostingProvider)],
  ];
}
