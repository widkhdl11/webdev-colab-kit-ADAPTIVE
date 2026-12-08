"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/shared/ui/step-dialog";
import { sendBackToTiers } from "../api/box-requests";
import s from "./box-manage.module.css";

// 큰 상자 보내기 → 상자 선택 「이전 단계」 (revgift-box INV-GB8b ② · 사용자 2026-12-08 「가」).
// 큰 상자가 하나도 들어오기 전에만 보인다(부르는 쪽이 정한다) — 판정은 서버가 선물함 줄을 잠근 뒤 다시 한다.
// 6자리는 그대로지만 돌아가 있는 동안 온 큰 상자는 보류되므로 확인 창에서 먼저 알린다.

export function BoxStepBack({ boxId }: { boxId: string }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const o = await sendBackToTiers(boxId);
    setBusy(false);
    setAsk(false);
    if (o.kind === "ok") return router.refresh();
    if (o.kind === "login") return router.push(`/login?next=${encodeURIComponent(`/creator/revgift-boxes/${boxId}`)}`);
    // 거부(그 사이 큰 상자가 들어옴)여도 다시 읽지 않는다 — 다시 읽으면 이 버튼이 사라지면서 거부 문구도 같이 사라진다(ux 리뷰 12-08). 다음에 화면을 열면 바뀐 단계가 보인다
    setError(o.kind === "refused" ? o.message : "이전 단계로 돌아가지 못했습니다. 잠시 후 다시 시도해 주세요.");
  };

  return (
    <>
      <div role="alert">{error ? <p className="err">{error}</p> : null}</div>
      <div className={`${s.stepBar} ${s.stepBarBack}`}>
        <button className="btn btn--line" type="button" onClick={() => setAsk(true)}>
          이전 단계
        </button>
      </div>
      <ConfirmDialog
        open={ask}
        centered
        title="상자 선택으로 돌아갈까요?"
        description="주소 6자리는 그대로입니다. 돌아가 있는 동안 팬꾹에 도착한 큰 상자는 바로 받지 못하고 보류됩니다."
        onCancel={() => setAsk(false)}
      >
        <button className="btn btn--line" type="button" disabled={busy} onClick={() => setAsk(false)}>
          닫기
        </button>
        <button className="btn" type="button" onClick={() => void back()} aria-busy={busy || undefined} aria-disabled={busy || undefined}>
          상자 선택으로
        </button>
      </ConfirmDialog>
    </>
  );
}
