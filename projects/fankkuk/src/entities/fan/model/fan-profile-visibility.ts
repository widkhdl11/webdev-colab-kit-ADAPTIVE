// 팬 프로필(사진)이 그 팬이 팔로우한 크리에이터에게 보이기 시작하는 때 — 개인정보처리방침 새 판 시행일(카드 d3, 2026-12-12).
// 실제로 가리는 곳은 DB 함수 public.fan_profile_visible_from() 이다(sidebar-follow-autocomplete INV-FF2).
// 이 값은 그 함수와 같아야 하고, 통합 시험(creator-follower-zone-db)이 둘을 맞대어 본다.
export const FAN_PROFILE_VISIBLE_FROM = "2027-01-11T00:00:00+09:00";
