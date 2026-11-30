// Next 가 redirects 의 source 를 맞춰 보는 데 쓰는 경로 매칭(내장 path-to-regexp)에는 타입 정의가 없다 — 시험이 쓰는 두 함수만 선언한다.
declare module "next/dist/compiled/path-to-regexp" {
  export function match(path: string): (pathname: string) => false | { path: string; params: Record<string, string | string[]> };
  export function compile(path: string): (params: Record<string, string | string[]>) => string;
}
