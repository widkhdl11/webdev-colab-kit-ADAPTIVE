import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const EXCLUDE = ["**/node_modules/**", "**/.next/**", "tests/integration/**"];

// 시험 환경을 파일 확장자로 나눈다(2026-12-04).
// - .tsx(화면을 그리는 시험) → jsdom. .ts(로직·서버 시험) → node — 실제로 서버에서 도는 코드는 node 에서 시험하는 편이 운영과 같다.
// - 예외는 파일 맨 위 주석 `// @vitest-environment jsdom`(또는 node)으로 고른다. 주석이 이 설정보다 우선한다.
// - 묶음 이름 순서가 시간을 정한다: vitest 는 묶음 이름순으로 줄을 세운 뒤 그 안에서 오래 걸리는 파일을 먼저 보낸다.
//   가장 오래 걸리는 파일이 화면 시험이라 "dom" 이 "node" 보다 앞이어야 한다(이름을 logic·screen 으로 두었더니
//   화면 시험이 로직 시험이 다 끝난 뒤에야 출발해 나눈 효과가 사라졌다).
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    globals: true,
    // 운영 배포 환경이면 테스트를 시작하지 않고 실패한다(운영 비밀값을 든 채 돌지 않게)
    globalSetup: ["./tests/setup/refuse-production-env.ts"],
    projects: [
      {
        extends: true,
        test: { name: "dom", environment: "jsdom", include: ["src/**/*.test.tsx", "tests/**/*.test.tsx"], exclude: EXCLUDE },
      },
      {
        extends: true,
        test: { name: "node", environment: "node", include: ["src/**/*.test.ts", "tests/**/*.test.ts"], exclude: EXCLUDE },
      },
    ],
  },
});
