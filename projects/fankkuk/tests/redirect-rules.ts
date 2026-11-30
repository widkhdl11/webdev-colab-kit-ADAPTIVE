import { compile, match } from "next/dist/compiled/path-to-regexp";

type Rule = { source: string; destination: string; permanent?: boolean };

/**
 * next.config redirects 규칙을 Next 와 같은 경로 매칭(내장 path-to-regexp)으로 적용해 본다 — 맞는 첫 규칙의 목적지, 없으면 null.
 * 목적지의 경로 부분만 compile 하고 ?·# 뒤는 그대로 붙인다(Next 도 경로 칸만 바꾼다).
 */
export function redirectOf(rules: readonly Rule[], path: string): { to: string; permanent: boolean } | null {
  for (const r of rules) {
    const hit = match(r.source)(path);
    if (!hit) continue;
    const cut = r.destination.search(/[?#]/);
    const pathPart = cut < 0 ? r.destination : r.destination.slice(0, cut);
    const rest = cut < 0 ? "" : r.destination.slice(cut);
    return { to: compile(pathPart)(hit.params) + rest, permanent: r.permanent === true };
  }
  return null;
}
