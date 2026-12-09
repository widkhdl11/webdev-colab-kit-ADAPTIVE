// 옛 주소 → 지금 주소 (next.config 의 redirects 가 읽는다 — 2026-12-01 사용자 지시).
// 설정에서 넘기면 페이지를 그리기 전에 308 이 정해진다. 페이지 안에서 넘기면 그 위에 로딩 화면(loading.tsx)이 있을 때 응답이 먼저 시작돼
// 200 + <meta http-equiv="refresh"> 로 나간다(옛 주소 넷 중 /creator·/me 아래 둘은 지금도 로딩 화면 아래다). 검색 로봇과 북마크가 「옮겨졌다」고 정확히 받게 설정에서 308 로 넘긴다.
// 요청의 쿼리(?page=2 등)는 Next 가 그대로 붙여 넘긴다.
// 넘길지 말지 DB 를 읽어야 하는 넘김(닉네임을 바꾼 크리에이터 페이지 등)은 여기 둘 수 없다 — 그 페이지 안에 남는다.

export type OldPathRedirect = { source: string; destination: string; permanent: true };

export const OLD_PATH_REDIRECTS: readonly OldPathRedirect[] = [
  // 공지사항의 주소는 /notices 다(공지 상세 페이지는 없다)
  { source: "/notice", destination: "/notices", permanent: true },
  // 옛 「내 팬꾹 꾸미기」 — 2026-11-14 두 구역을 프로필 수정 「채널」 탭으로 옮겼다(DECISIONS 같은 날). 2026-12-03 링크 미리보기 이미지는 「꾸미기」 탭으로,
  // 2026-12-06 v3 에서 그 구역을 없애(미리보기는 늘 프로필 사진) 꾸미기 탭 맨 위로 넘긴다. 로그인·역할 확인은 넘어간 화면이 한다
  { source: "/creator/customize", destination: "/creator/profile?tab=look", permanent: true },
  // 옛 역조공 보내기 화면 — 닫았다(revgift-box INV-GB22). 「팬에게 보내기」는 선물함 흐름 하나뿐이다
  { source: "/creator/revgifts/new", destination: "/creator/revgift-boxes/new", permanent: true },
  // 옛 받은 선물 상세 — 같은 주문번호의 선물 상세로(action-center INV-J12). 이미 나간 알림 링크가 살아 있어야 한다.
  // :orderNo 는 경로 한 칸만 받는다 — /me/revgifts/a/b 는 넘기지 않는다. 누구 것인지·있는지는 넘어간 상세가 판정한다
  { source: "/me/revgifts/:orderNo", destination: "/gifts/:orderNo", permanent: true },
  // 옛 역할 홈 — 2026-12-09 팬·크리에이터 홈을 `/` 하나로 합쳤다(DECISIONS 같은 날). 정확히 이 두 주소만 — /creator/… 아래 화면은 그대로다
  { source: "/home", destination: "/", permanent: true },
  { source: "/creator", destination: "/", permanent: true },
];
