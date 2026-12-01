import { PageLoading } from "@/widgets/site-header/ui/page-loading";

// 페이지를 옮기는 순간 바로 보이는 화면 — 상단 바는 그대로, 본문 자리만 뼈대(Next 가 미리 받아 둔다).
// 로그인 뒤 화면에만 둔다(2026-12-01 사용자 d6): 공개 페이지는 서버가 보내는 HTML 에 본문이 숨김 칸 없이 바로 들어가야 해서 로딩 화면 밖에 있다.
export default function Loading() {
  return <PageLoading />;
}
