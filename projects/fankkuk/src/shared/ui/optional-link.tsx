import Link from "next/link";
import type { ReactNode } from "react";

// 주소가 있으면 링크, 없으면 글자 그대로. 어느 값에 주소가 있는지는 부르는 쪽(엔티티)이 정한다.
export function OptionalLink({ href, className, children }: { href: string | null; className?: string; children: ReactNode }) {
  return href ? (
    <Link className={className} href={href}>
      {children}
    </Link>
  ) : (
    <>{children}</>
  );
}
