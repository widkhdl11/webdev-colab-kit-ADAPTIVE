"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import a from "@/shared/ui/admin.module.css";
import { postOrderDelivery } from "../api/post-order-delivery-client";
import type { OrderDeliveryTarget } from "../model/set-order-delivery";

// 대표의 배송 완료·되돌리기 버튼 + 확인 창 (delivery-status INV-DS15). 배송 완료인 주문이면 되돌리기, 아니면 배송 완료로 바꾸기.
// 확인 창을 한 번 거친다. 처리하는 중에는 다시 누르거나 닫을 수 없다(ConfirmDialog). 판정(대표·설정값·주문 상태·잠금)은 DB 가 한다.

type Props = {
  orderNo: string;
  /** 지금 주문의 배송 칸 — delivered 면 되돌리기 */
  delivered: boolean;
};

const COPY: Record<OrderDeliveryTarget, { open: string; title: (no: string) => string; body: string; confirm: string; busy: string }> = {
  delivered: {
    open: "배송 완료로 바꾸기",
    title: (no) => `${no} 배송 완료로 바꿀까요?`,
    body: "팬과 크리에이터 화면에 도착으로 보여요.",
    confirm: "배송 완료로 바꾸기",
    busy: "바꾸는 중",
  },
  in_transit: {
    open: "배송 중으로 되돌리기",
    title: (no) => `${no} 배송 중으로 되돌릴까요?`,
    body: "대표가 바꾼 배송 완료와 그 날짜가 지워져요.",
    confirm: "배송 중으로 되돌리기",
    busy: "되돌리는 중",
  },
};

export function OrderDeliveryButton({ orderNo, delivered }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const to: OrderDeliveryTarget = delivered ? "in_transit" : "delivered";
  const copy = COPY[to];

  async function confirm() {
    setBusy(true);
    setError(null);
    const outcome = await postOrderDelivery({ orderNo, to });
    setBusy(false);
    if (outcome.kind === "ok") {
      setOpen(false);
      router.refresh();
      return;
    }
    setError(outcome.message);
    router.refresh(); // 그 사이 바뀐 상태(다른 사람이 먼저 바꿈 등)가 화면에 바로 보이게
  }

  return (
    <>
      <button
        type="button"
        className={`${a.btn} ${a.btnLine}`}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {copy.open}
      </button>
      <ConfirmDialog
        open={open}
        title={copy.title(orderNo)}
        confirmLabel={copy.confirm}
        busyLabel={copy.busy}
        busy={busy}
        error={error}
        onConfirm={() => void confirm()}
        onClose={() => setOpen(false)}
      >
        <p>{copy.body}</p>
      </ConfirmDialog>
    </>
  );
}
