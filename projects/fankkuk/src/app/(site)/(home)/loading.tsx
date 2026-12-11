import { PageLoading } from "@/widgets/site-header/ui/page-loading";

// 홈을 여는 순간 바로 보이는 화면(2026-12-12 응답 시간) — 로그인 뒤 홈은 읽을 것이 많아 다 모일 때까지 빈 화면이었다.
// 상단 바는 마지막으로 그린 그대로, 본문 자리만 뼈대. 주소를 직접 열면 뼈대 없이 화면 읽기 안내만 먼저 가고,
// 그동안 브라우저가 글꼴·스크립트를 먼저 받는다. 홈만 이 묶음((home))에 두어 다른 화면의 이동 모양은 그대로다.
export default function Loading() {
  return <PageLoading />;
}
