// 보안 알림 방패(체크 든 방패) — 채널 인증 보안 줄(signup INV-U23, 2026-12-04 시안 channel-verify-after-signup-20261204 A안).
// 색은 글자색을 따라간다. 홈 「지금 할 일」과 처리할 일 화면이 같이 쓴다(위젯끼리 import 하지 않으므로 shared 에 둔다).
export function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg data-icon="line" data-shield="" className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}
