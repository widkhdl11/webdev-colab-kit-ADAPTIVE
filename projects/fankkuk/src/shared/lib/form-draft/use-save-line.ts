import { useState } from "react";

// 저장 줄의 진행 상태(design-prompt 9-5의 4)·12-10) — 저장 중 · 실패 문구 · 막 저장한 값.
// 저장에 성공하면 그 값의 snapshot 을 기억한다 — 지금 값이 그 snapshot 과 같은 동안(다음 변경 전까지) 결과 한 줄 「저장되었습니다.」를 남긴다.
// 실패하면 문구를 남긴다 — 변경이 그대로 남아 있으므로 저장 줄과 오류가 함께 보인다. 다시 저장을 누르거나 되돌리면 문구를 지운다.
export type SaveLine = {
  saving: boolean;
  error: string | null;
  /** 지금 값(snapshot)이 막 저장한 값과 같은가 */
  savedFor: (snapshot: string) => boolean;
  begin: () => void;
  fail: (message: string) => void;
  succeed: (savedSnapshot: string) => void;
  /** 저장 없이 끝냈다(로그인 화면으로 가는 등) — 저장 중 표시만 푼다 */
  stop: () => void;
  clearError: () => void;
};

export function useSaveLine(): SaveLine {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  return {
    saving,
    error,
    savedFor: (snapshot) => saved !== null && saved === snapshot,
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
