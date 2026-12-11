// 홈에 있을 때 홈으로 가는 링크(로고·사이드바 「홈」)를 누르면 주소가 그대로라 아무 일도 일어나지 않는다 —
// 그때는 화면을 맨 위로 올린다(2026-12-12 사용자 「왼쪽 위 팬꾹 아이콘 누르면 홈으로 가게」). 다른 화면에서는 링크가 그대로 홈으로 간다.
export function scrollTopIfHome(href: string = "/"): void {
  if (href !== "/" || window.location.pathname !== "/") return;
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
}
