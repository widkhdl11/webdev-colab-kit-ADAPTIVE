// 알림 목록 — 정리안(hwl/shared/reports/req-fankkuk-20261210-2/notify-scope.md)과 그 「범위 밖」 목록, 그리고 지금 코드가 보내는 종류(사실 확인 2번).
// 이름·설명은 후보 문구다(2026-12-11 추가 지시 1 — 흔한 서비스 말, 용어집 대표 표기, 「~하면 알려 드립니다」). 실제 회원 정보는 넣지 않았다.
// cat: progress = 선물이 진행되는 소식(끌 수 있음) · request = 해 주셔야 할 일(끌 수 없음) · trouble = 문제가 생겼을 때(끌 수 없음)
// to: fan | creator | both
// userA: 사용자가 그 묶음의 예로 직접 든 것(시안 A에서 「(가정)」을 붙이지 않는다)
// scopeBasic: 정리안이 「기본 알림」으로 적은 것(출고·도착·답장·전부 종료) — 시안 A에서 「(가정)」을 붙이지 않는다
// listB: 작업 지시문이 시안 B의 묶음에 직접 적은 것(시안 B에서 「(가정)」을 붙이지 않는다)
// kind: 코드의 알림 종류 키(보고용, 화면에 쓰지 않는다)
window.NOTI = {
  items: [
    // ── 선물·배송 알림 ──
    { id: "approved", to: "fan", cat: "progress", listB: true, kind: "gift_approved",
      name: "선물 승인 완료", when: "크리에이터가 내 선물을 승인하면 알려 드립니다" },
    { id: "shipped", to: "fan", cat: "progress", listB: true, scopeBasic: true, kind: "shipped",
      name: "배송 시작", when: "팬꾹이 선물을 크리에이터에게 발송하면 알려 드립니다 · 2시간 안에 발송한 선물은 모아서 한 번에" },
    { id: "delivered", to: "fan", cat: "progress", listB: true, scopeBasic: true, kind: "delivered",
      name: "배송 완료", when: "선물이 크리에이터에게 도착하면 알려 드립니다 · 택배사 연동 후 제공" },
    { id: "reply", to: "fan", cat: "progress", listB: true, scopeBasic: true, kind: "gift_reply",
      name: "크리에이터 답장", when: "크리에이터가 내 선물에 답장을 남기면 알려 드립니다" },
    { id: "c_shipped", to: "creator", cat: "progress", listB: true, scopeBasic: true, kind: "shipped(revgift)",
      name: "배송 시작", when: "팬에게 보낸 선물이 발송되면 알려 드립니다 · 2시간 안에 발송한 선물은 모아서 한 번에" },
    { id: "c_done", to: "creator", cat: "progress", listB: true, scopeBasic: true, kind: "(코드에 없음)",
      name: "보낸 선물 배송 완료", when: "팬에게 보낸 선물이 모두 도착하면 한 번 알려 드립니다 · 택배사 연동 후 제공" },

    // ── 확인 요청 알림 ──
    { id: "c_approve", to: "creator", cat: "request", listB: true, kind: "approval_request · approval_reminder",
      name: "승인 요청", when: "팬이 선물을 결제하면 알려 드립니다 · 3일째와 6일째에 한 번 더" },
    { id: "c_check", to: "creator", cat: "request", userA: true, listB: true, kind: "creator_check",
      name: "받을지 정하기 요청", when: "검수에서 블루투스·전파 기기 등 받을지 정해야 하는 물건이 나오면 알려 드립니다" },
    { id: "diff", to: "fan", cat: "request", userA: true, listB: true, kind: "difference_due",
      name: "추가 결제 요청", when: "도착한 상자가 결제한 크기보다 커서 차액 결제가 필요하면 알려 드립니다" },
    { id: "ret_addr", to: "both", cat: "request", userA: true, listB: true, kind: "return_address · return_address_reminder",
      name: "반송 주소 확인", when: "상자를 반송할 주소가 필요하면 알려 드립니다 · 기한 전에 한 번 더" },
    { id: "revgift", to: "fan", cat: "request", kind: "revgift_offer",
      name: "크리에이터 선물 수락 요청", when: "크리에이터가 보낸 선물을 받을지 정해야 하면 알려 드립니다" },

    // ── 문제 발생 알림 ──
    { id: "hold_fan", to: "fan", cat: "trouble", kind: "hold_fan",
      name: "검수 기준에 맞지 않는 상자", when: "보낸 상자에 보낼 수 없는 물건이 있어 반송해야 하면 알려 드립니다" },
    { id: "c_hold", to: "creator", cat: "trouble", kind: "hold",
      name: "추적 장치 발견", when: "받은 선물에서 위치 추적 장치가 나와 신고 여부를 정해야 하면 알려 드립니다" },
    { id: "no_code", to: "both", cat: "trouble", kind: "box_no_code",
      name: "코드 미기재 상자", when: "주소에 6자리 코드가 없는 상자가 도착하면 알려 드립니다" },
    { id: "missing", to: "fan", cat: "trouble", kind: "box_missing",
      name: "상자 미도착", when: "결제 후 7일·14일이 지나도 상자가 도착하지 않으면 알려 드립니다 · 25일째 자동 취소 예정 안내" },
    { id: "pending_box", to: "fan", cat: "trouble", kind: "gift_pending_box",
      name: "거절 후 도착한 상자", when: "크리에이터가 거절한 선물의 상자가 뒤늦게 도착하면 알려 드립니다" },
    { id: "undelivered", to: "fan", cat: "trouble", kind: "gift_undelivered",
      name: "선물 전달 실패", when: "크리에이터가 거절했거나 7일 안에 승인하지 않으면 알려 드립니다" },
    { id: "canceled", to: "fan", cat: "trouble", listB: true, kind: "payment_canceled · difference_canceled",
      name: "결제 취소", when: "결제나 추가 결제가 취소되면 알려 드립니다" },
  ],
  // 수신 설정과 관계없이 가는 안내 — 묶음 제목 없이 필수 알림(시안 A 는 마지막 묶음, C 는 표) 아래 한 줄
  //   계정·보안 안내 = 이메일 변경 안내·가입 완료 안내. 크리에이터의 채널 인증 안내는 계정·보안으로 읽히지 않아 따로 적는다
  always: {
    fan: "인증번호, 계정·보안 안내, 1:1 문의 답변은 수신 설정과 관계없이 발송됩니다.",
    creator: "인증번호, 계정·보안 안내, 채널 인증 안내, 1:1 문의 답변은 수신 설정과 관계없이 발송됩니다.",
  },
};
