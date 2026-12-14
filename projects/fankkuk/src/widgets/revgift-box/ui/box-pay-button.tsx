"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { postBox } from "@/features/revgift-box-manage/api/box-requests";
import { PaymentStep } from "@/features/checkout/ui/payment-step";

// 명세서 「결제하기」(revgift-box INV-GB18) — 누르면 서버가 결제 대기를 만들고(금액은 저장된 명세서 금액), 같은 자리에 결제창이 뜬다.
// 결제가 끝나면 서버가 승인한 뒤 이 선물함 화면으로 돌려보낸다.
// 「지금 할 일」 명세서 카드의 「결제하기」로 왔으면(브라우저 주소의 pay=1, INV-GB26) 누르지 않아도 한 번 시작해 결제 수단 칸을 연 채로 보인다.
// pay=1 은 서버가 넘긴 값이 아니라 지금 주소에서 읽는다 — 뒤로·앞으로 가기로 캐시된 화면이 다시 붙어도, 지운 뒤의 주소에는 pay=1 이 없어 다시 시작하지 않는다.
// 시작한 뒤 주소의 pay=1 을 지운다 — 새로고침할 때마다 결제 대기가 새로 생기지 않게. 결제 결과 문구가 떠 있는 동안(canAutoStart 거짓)은 시작하지 않는다.

const startReply = z.object({ tossOrderId: z.string(), amountKrw: z.number().int().positive() });

export function BoxPayButton({ boxId, boxName, clientKey, canAutoStart = false }: { boxId: string; boxName: string; clientKey: string; canAutoStart?: boolean }) {
  const params = useSearchParams();
  const autoStart = canAutoStart && params?.get("pay") === "1";
  const [pending, setPending] = useState<{ orderId: string; amountKrw: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const started = useRef(false);
  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("pay");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    void start();
    // start 는 이 화면이 그려질 때 한 번만 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  async function start() {
    setBusy(true);
    setError(null);
    const r = await postBox(`/api/revgift-boxes/${encodeURIComponent(boxId)}/pay`, {}, (d) => startReply.parse(d));
    setBusy(false);
    if (r.kind === "ok") setPending({ orderId: r.data.tossOrderId, amountKrw: r.data.amountKrw });
    else if (r.kind === "login") window.location.assign(`/login?next=${encodeURIComponent(`/creator/revgift-boxes/${boxId}`)}`);
    else setError(r.kind === "refused" ? r.message : "결제를 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }

  if (pending) {
    if (!clientKey) {
      return (
        <p className="err" role="alert">
          현재 결제를 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.
        </p>
      );
    }
    return (
      <PaymentStep
        clientKey={clientKey}
        pending={{ orderId: pending.orderId, orderNo: boxId, amountKrw: pending.amountKrw }}
        route={{
          orderName: `팬꾹 선물함 ${boxName}`.slice(0, 100),
          successPath: "/api/revgift-boxes/checkout/success",
          failPath: `/creator/revgift-boxes/${encodeURIComponent(boxId)}?payment=failed`,
        }}
      />
    );
  }
  return (
    <div>
      <button type="button" className="btn" onClick={start} disabled={busy}>
        결제하기
      </button>
      {error ? (
        <p className="err" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
