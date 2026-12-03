import { isRevgiftOrderNo } from "./revgift-order-no";

// 받기 링크는 그 몫의 선물 상세 「지금 할 일」 칸(`/gifts/{주문번호}#todo` — action-center INV-J12·J13).

/** INV-R12: 팬에게 가는 알림에는 보낸 크리에이터 이름과 받기 링크만 들어간다. 주소는 넣을 자리가 없다. */
export function buildRevgiftNotice(input: { creatorName: string; orderNo: string }): { text: string; link: string } {
  if (!isRevgiftOrderNo(input.orderNo)) throw new Error("notice: 팬에게 보내기 주문번호 형식이 아니다");
  return { text: `${input.creatorName}님이 보낸 선물입니다. 수령 여부를 선택해 주세요.`, link: `/gifts/${input.orderNo}#todo` };
}
