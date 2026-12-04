// 테스트 전체를 시작하기 전에 한 번 돈다(vitest globalSetup) — 운영 배포 환경이면 테스트를 하나도 시작하지 않고 실패한다.
// 운영 빌드에는 운영 비밀값이 환경 변수로 들어 있어, 그대로 돌면 테스트가 실제 외부 창구에 요청을 보낼 수 있다
// (2026-12-04 팬꾹 운영 빌드에서 주소 저장 테스트가 운영 서명 창구에 닿았다). 배포 빌드 명령은 `env -i` 로 환경을 비우고
// 테스트를 돌린다 — 그 부분이 나중에 빠지면 비밀값을 든 채 도는 대신 여기서 빌드가 멈춘다.
export default function refuseProductionEnv(): void {
  if (process.env.VERCEL_ENV === "production") {
    throw new Error(
      "운영 배포 환경(VERCEL_ENV=production)에서는 테스트를 돌리지 않는다 — 운영 비밀값이 테스트에 보인다. vercel.json 의 buildCommand 가 `env -i …` 로 환경을 비우는지 확인한다.",
    );
  }
}
