import type { SignupStopEvent } from "../model/record-signup-stop";

// 브라우저에서 「나중에 하기」 기록을 보낸다(creator-verification INV-V23). 화면 이동과 함께 눌리므로
// keepalive 로 보내 페이지가 바뀌어도 요청이 끝까지 가게 하고, 결과는 기다리지 않는다(기록 실패가 이동을 막지 않는다).
export const SIGNUP_STOP_PATH = "/api/creator/signup-stop";

export function sendSignupStop(event: SignupStopEvent): void {
  try {
    void fetch(SIGNUP_STOP_PATH, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event }), keepalive: true }).catch(() => undefined);
  } catch {
    // 기록은 덤이다 — 보내지 못해도 이동은 그대로
  }
}
