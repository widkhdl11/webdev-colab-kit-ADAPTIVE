import { useState } from "react";

// 저장 줄의 진행 상태(design-prompt 9-5의 4)·12-10) — 저장 중 · 실패 문구 · 막 저장한 값.
// 결과(성공 한 줄 「저장되었습니다.」 · 실패 문구)는 「다음 변경 전까지」만 남는다 — 지금 값(snapshot)이 한 번이라도 바뀌면 지운다.
// 바뀐 뒤 다시 원래 값으로 돌아와도(되돌리기 · 켰다 끄기 · 쳤다 지우기) 결과는 돌아오지 않는다.
// (2026-12-06 팬 계정 설정 리뷰 — 전에는 「막 저장한 값과 같은가」만 봐서, 저장 뒤 바꿨다 돌아오면 「저장되었습니다.」가 다시 뜨고
//  저장 줄이 초점을 결과 줄로 옮겨 치던 글자가 칸에 들어가지 않았다. 실패한 뒤 손으로 원래 값으로 돌리면 바꾼 것이 없는데 오류 때문에 저장 줄이 남았다.)
// 실패하면 문구를 남긴다 — 변경이 그대로 남아 있으므로 저장 줄과 오류가 함께 보인다. 다시 저장을 누르거나, 되돌리거나, 값을 바꾸면 지운다.
export type SaveLine = {
  saving: boolean;
  error: string | null;
  /** 막 저장한 값 그대로인가 — 저장에 성공한 뒤 아직 한 번도 바꾸지 않았다(결과 한 줄을 남긴다) */
  saved: boolean;
  begin: () => void;
  fail: (message: string) => void;
  succeed: (savedSnapshot: string) => void;
  /** 저장 없이 끝냈다(로그인 화면으로 가는 등) — 저장 중 표시만 푼다 */
  stop: () => void;
  clearError: () => void;
};

/** snapshot: 저장 줄이 맡은 값 전체를 한 줄로 만든 것(useSaveBaseline 에 넘기는 것과 같은 값) */
export function useSaveLine(snapshot: string): SaveLine {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // 값이 바뀌었는지는 렌더 중에 지난 값과 비교해 바로 맞춘다(React 의 「바뀐 값에 맞춰 상태 고치기」 방식 —
  // 효과로 하면 옛 결과가 한 번 그려지고, 그 사이 저장 줄의 초점 옮기기가 먼저 돈다)
  const [seen, setSeen] = useState(snapshot);
  if (seen !== snapshot) {
    setSeen(snapshot);
    setSaved(null);
    setError(null);
  }
  return {
    saving,
    error,
    saved: saved !== null && saved === snapshot,
    begin: () => {
      setSaving(true);
      setError(null);
      setSaved(null);
    },
    fail: (message) => {
      setSaving(false);
      setError(message);
    },
    succeed: (savedSnapshot) => {
      setSaving(false);
      setError(null);
      setSaved(savedSnapshot);
    },
    stop: () => setSaving(false),
    clearError: () => setError(null),
  };
}
