import { HANDLE_LOCK_DAYS, HANDLE_MAX, HANDLE_MIN, HANDLE_RETIRE_DAYS } from "@/entities/creator/model/creator-handle";
import { LINK_GRACE_DAYS, RECHECK_DAYS, VERIFICATION_TRIES } from "@/entities/creator/model/creator-verification";
import { ANNIVERSARY_MARK_DAYS, DDAY_WINDOW_DAYS } from "@/entities/creator/model/receiving";
import { REPLY_LINE_MAX, REPLY_PHRASE_TEXT, REPLY_PHRASES } from "@/entities/gift-reply/model/reply";
import { HARD_ACTION_LABEL, HARD_PERIOD_LABEL, HARD_PERIODS, HARD_REASON_OPTION_LABEL, HARD_REASONS } from "@/entities/gift-item/model/hard-items";
import { MAX_DECRYPTS_PER_BOX } from "@/entities/address/model/access-log";
import { APPROVAL_DEADLINE_DAYS } from "@/entities/order/config/approval-deadline";
import { CREATOR_CHECK_DAYS } from "@/entities/parcel/model/creator-check";
import type { PublicSendPrices } from "@/entities/revgift-box/api/read-public-send-prices";
import { BOX_CAPACITY_MAX, BOX_PAY_DUE_DAYS } from "@/entities/revgift-box/model/box-rules";
import { CHOSEN_TIERS, TIER_NAME, TIER_RULE } from "@/entities/revgift-box/model/box-tiers";
import { NO_ADDRESS_ASK, OPERATOR_NAME, PROMISE } from "@/shared/config/site-copy";
import { type LegalDoc } from "./legal-doc";

// 크리에이터 이용 안내(/guide/creator). 사실의 근거: terms-doc·privacy-doc(검토된 문장) · 화면 글자(creator-settings·creator-account·
// creator-customize·approval-window·creator-action-center·access-log·revgift-send·revgift-sent·gift-reply) ·
// specs(creator-verification·approval-signature·creator-receiving·hard-items·gift-reply·creator-link·revgift-box·decline-block).
// 넣지 않은 것(지금 결정): 예비 승인 수단·답장 스탬프·광고 표시 안내.
// 「팬에게 보내기」 절은 선물함 흐름(revgift-box, 2026-12-02 사용자 승인 문구) — 금액은 page 가 읽어 넘긴 설정값(public_fan_send_prices).

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const quoteList = (xs: readonly string[]) => xs.map((x) => `「${x}」`).join(" · ");

export function guideCreatorDoc(send: PublicSendPrices): LegalDoc {
  return {
    title: "크리에이터 이용 안내",
    lead: "크리에이터 가입부터 선물 승인·수령·답장·팬에게 보내기까지 이용 방법을 안내합니다.",
    summary: [
      "채널을 만들면 크리에이터 찾기에 표시 · 본인 채널 인증을 마치면 선물 받기와 이름 옆 인증 표시",
      "선물마다 카카오톡 인증으로 개별 승인 · 승인한 선물만 배송",
      PROMISE.address,
    ],
    facts: [["운영", OPERATOR_NAME]],
    sections: [
      {
        id: "signup",
        title: "크리에이터 가입",
        blocks: [
          {
            kind: "steps",
            items: [
              "회원가입 첫 단계 「유형 선택」에서 「크리에이터」를 선택해 주세요.",
              "「정보 입력」에서 아이디·이메일·비밀번호·휴대폰 번호를 입력해 주세요.",
              "「카카오톡 연결」에서 카카오톡으로 휴대폰 번호의 명의자를 확인해 주세요. 이때 계정이 만들어집니다.",
              "「배송지 등록」에서 선물을 받을 주소를 등록해 주세요.",
              "「내 팬꾹 만들기」에서 닉네임·팬덤 이름(선택)·태그를 정하면 가입이 끝나고 크리에이터 찾기에 표시됩니다. 선물을 받으려면 가입 뒤 「지금 할 일」에서 본인 채널 인증을 마쳐 주세요.",
            ],
          },
        ],
      },
      {
        id: "channel-check",
        title: "본인 채널 인증",
        blocks: [
          { kind: "text", text: "활동 채널을 소유한 본인이 맞는지 확인합니다. 인증 전에도 크리에이터 찾기에 표시되지만, 선물은 채널 인증을 마친 뒤부터 받을 수 있습니다. 인증을 마치면 이름 옆에 인증 표시가 붙고 크리에이터 찾기에서 먼저 보입니다." },
          {
            kind: "steps",
            items: [
              "「지금 할 일」의 채널 인증 줄을 누르거나, 「프로필 수정」의 「채널」 탭에서 「본인 채널 인증」 항목을 찾아 주세요.",
              "팬꾹 링크가 아직 없다면 같은 항목에서 팬꾹 링크를 먼저 만들어 주세요. 만든 뒤 30일 동안은 바꿀 수 없습니다.",
              "내 팬꾹 링크를 복사해 채널 소개(프로필 링크 칸)에 올려 주세요.",
              "「채널 주소」에 내 채널의 주소를 붙여 넣고 「채널 인증 요청」을 눌러 주세요.",
              "팬꾹이 채널을 열어 팬꾹 링크를 확인합니다. 결과는 같은 항목에서 볼 수 있습니다.",
            ],
          },
          {
            kind: "list",
            items: [
              "채널 소개나 프로필 링크 칸에 걸린 주소가 내 팬꾹 링크와 같아야 합니다. 사이트 주소만 올리거나, 단축 주소·링크 모음 페이지를 거친 주소, 게시물·댓글에만 있는 링크는 확인되지 않습니다.",
              `팬꾹 링크는 확인이 끝난 뒤에도 내리지 말아 주세요. 팬꾹은 ${RECHECK_DAYS}일마다, 그리고 팬꾹 링크 주소를 바꾸면 바로 링크가 그대로 있는지 다시 확인합니다.`,
              `다시 확인할 때 링크가 없으면 ${LINK_GRACE_DAYS}일 안에 다시 올리고 「채널 인증 재요청」을 눌러 주세요. 그동안 선물은 그대로 받을 수 있습니다. 기간이 지나면 채널 인증이 취소되고, 다시 인증할 때까지 새 선물을 받을 수 없습니다. 이미 등록된 선물은 그대로 진행됩니다.`,
              "치지직 채널은 「치지직으로 바로 확인」 버튼이 보이면 치지직 계정으로 로그인해 바로 확인할 수 있습니다.",
              `한 채널로는 확인 요청을 최대 ${VERIFICATION_TRIES}번까지 할 수 있습니다. 횟수를 모두 사용했다면 1:1 문의를 이용해 주세요.`,
              "하나의 채널은 하나의 계정에서만 확인받을 수 있습니다. 이미 다른 계정에서 확인받은 채널이라면 1:1 문의를 이용해 주세요.",
            ],
          },
        ],
      },
      {
        id: "page-link",
        title: "크리에이터 페이지와 링크 주소",
        blocks: [
          { kind: "text", text: "팬이 선물을 보내는 크리에이터 전용 페이지입니다. 본인 채널 인증을 마치면 이 페이지에서 선물을 받을 수 있습니다. 링크 주소를 등록해 방송이나 SNS에서 공유해 주세요." },
          {
            kind: "steps",
            items: [
              "사이드바 「설정」의 「프로필 수정」에서 프로필 사진·닉네임·한 줄 소개를, 「꾸미기」 탭에서 배경 사진을 설정해 주세요.",
              "사이드바 「설정」의 「프로필 수정」에서 「채널」 탭을 열고, 「내 팬꾹 링크」 칸을 찾아 주세요.",
              `「링크 주소」에 영문·숫자·밑줄(_)로 ${HANDLE_MIN}~${HANDLE_MAX}자를 입력해 주세요. 로그인 아이디와 다른 값으로 정해 주세요.`,
              "「링크 주소 등록」을 누르고, 철자를 다시 확인한 뒤 「등록」을 눌러 주세요.",
              "「복사」를 눌러 링크 주소를 복사하고 방송이나 SNS에 붙여 주세요.",
            ],
          },
          {
            kind: "list",
            items: [
              "팬꾹 링크는 채널을 만든 뒤에 이용할 수 있습니다.",
              `링크 주소를 정하거나 바꾸면 ${HANDLE_LOCK_DAYS}일 동안 다시 바꿀 수 없습니다.`,
              `링크 주소를 바꾸면 ${HANDLE_RETIRE_DAYS}일 동안은 이전 주소로 접속해도 새 주소로 연결됩니다.`,
            ],
          },
        ],
      },
      {
        id: "customize",
        title: "링크 미리보기 이미지와 공지 이미지",
        blocks: [
          { kind: "text", text: "「링크 미리보기 이미지」는 사이드바 「설정」의 「프로필 수정」에서 「꾸미기」 탭에, 「공지 이미지 다운로드」는 「채널」 탭에 있습니다." },
          {
            kind: "steps",
            items: [
              "「링크 미리보기 이미지」에서 메신저나 SNS에 링크를 붙였을 때 보일 그림을 선택해 주세요. 프로필 사진과 팬마크 가운데 하나를 쓸 수 있습니다.",
              "「공지 이미지 다운로드」에서 크기를 선택해 주세요. 정사각형·세로형(스토리용)·가로형이 있습니다.",
              "‘다운로드’로 이미지를 저장하거나 ‘링크 복사’로 이미지 링크를 복사해 주세요.",
              "내 채널에 공지 이미지를 올려 팬꾹 링크를 안내해 주세요. 이미지에는 프로필 배경 사진·프로필 사진·이름·소개·‘팬꾹으로 선물 보내기’ 문구·링크 주소가 포함됩니다.",
              "스토리에서는 이미지 속 주소를 누를 수 없으니 링크 스티커를 따로 붙여 주세요.",
            ],
          },
          { kind: "text", text: "공지 이미지는 링크 주소를 정한 뒤에 받을 수 있습니다." },
        ],
      },
      {
        id: "address",
        title: "크리에이터 배송지",
        blocks: [
          {
            kind: "steps",
            items: [
              "배송지는 가입 4단계에서 등록합니다. 등록한 주소를 바꾸려면 「계정 설정」에서 「주소 설정」 칸을 펼쳐 주세요.",
              "‘주소 등록’을 눌러 주세요. 등록된 주소가 있다면 ‘주소 변경’을 눌러 주세요.",
              "주소를 등록하거나 바꿀 때마다 카카오톡 인증서로 서명합니다. 로그인만으로는 바꿀 수 없습니다. 가입 중 카카오톡 연결을 마친 뒤 10분 안에 하는 첫 등록은 그 서명으로 대신합니다.",
              "주소는 입력한 브라우저에서 암호화한 뒤 전송하고, 암호화된 상태로 보관합니다. 등록한 뒤에는 이 화면에서도 주소를 볼 수 없습니다.",
            ],
          },
          {
            kind: "list",
            items: [
              PROMISE.address,
              PROMISE.addressFan,
              "주소를 바꾸면 아직 송장을 출력하지 않은 선물부터 새 주소로 보냅니다.",
              "가입 중에 등록하지 못했다면 「지금 할 일」의 「배송지 등록」에서 등록할 수 있고, 첫 선물을 승인할 때도 입력할 수 있습니다.",
              NO_ADDRESS_ASK,
            ],
          },
        ],
      },
      {
        id: "approve",
        title: "선물 승인",
        blocks: [
          { kind: "text", text: "팬의 결제가 완료되면 승인 요청이 발송됩니다. 선물마다 개별 승인이 필요합니다." },
          {
            kind: "steps",
            items: [
              "사이드바 「지금 할 일」에서 「○○님이 선물을 보내려고 해요」 줄의 「승인하기」를 눌러 주세요.",
              "창에서 보낸 팬의 닉네임·선물 종류·상자 수·전자기기·금속 여부·기한을 확인합니다.",
              "받으려면 「카카오톡으로 승인」을 눌러 주세요.",
              "크리에이터 배송지가 없으면 이 단계에서 입력합니다. 주소 등록 서명을 마친 뒤 선물 승인 서명을 따로 진행합니다. 이미 주소가 등록되어 있다면 확인만 하고, 이사했다면 「주소 변경」에서 먼저 변경해 주세요.",
              "「카카오톡으로 승인하기」를 누르고 카카오톡 인증서로 서명하면 승인이 완료됩니다.",
              "승인한 선물과 받지 않은 선물은 사이드바 「받기」의 「승인 내역」에서 다시 볼 수 있습니다.",
            ],
          },
          {
            kind: "list",
            items: [
              PROMISE.approval,
              `결제가 끝난 때부터 ${APPROVAL_DEADLINE_DAYS * 24}시간(${APPROVAL_DEADLINE_DAYS}일) 안에 승인하지 않으면 자동으로 받지 않음 처리됩니다. 주말과 공휴일도 포함됩니다.`,
              "승인 요청 알림의 링크를 누르는 것만으로는 승인되지 않습니다. 창에서 서명까지 마쳐야 승인됩니다.",
              "받는 크리에이터의 비용 부담 없음",
            ],
          },
        ],
      },
      {
        id: "decline-block",
        title: "선물 거절·팬 차단",
        blocks: [
          {
            kind: "steps",
            items: [
              "승인 요청 창에서 「받지 않기」를 눌러 주세요.",
              "이 팬의 선물을 앞으로 받지 않으려면 ‘이 팬의 선물을 앞으로 받지 않기(차단)’를 선택해 주세요.",
              "「받지 않기」를 한 번 더 누르면 완료됩니다.",
            ],
          },
          {
            kind: "list",
            items: [
              "팬에게는 거절한 이유를 알리지 않습니다. 직접 받지 않기를 선택한 경우와 차단으로 받지 않게 된 경우는 팬 화면에 모두 「거절」로 표시됩니다. 승인 기한이 지난 선물은 별도로 표시됩니다.",
              "차단하면 그 팬이 보낸 선물 중 아직 승인하지 않은 선물은 모두 받지 않음 처리됩니다. 이미 승인한 선물은 그대로 보냅니다.",
              "차단은 닉네임이 아닌 계정을 기준으로 합니다. 차단된 팬도 크리에이터 페이지를 보거나 팔로우할 수 있습니다.",
            ],
          },
          { kind: "text", text: "차단은 다음 순서로 해제할 수 있습니다." },
          {
            kind: "steps",
            items: [
              "「계정 설정」에서 「차단한 팬」 칸을 펼쳐 주세요.",
              "팬의 닉네임 아래 「차단 해제」를 누르고, 창에서 「차단 해제」를 한 번 더 눌러 주세요.",
              "차단을 풀면 해당 팬이 다시 선물을 보낼 수 있습니다. 이미 거절한 선물은 복구되지 않습니다.",
            ],
          },
        ],
      },
      {
        id: "detector-check",
        title: "탐지기 반응 물품의 수령 확인",
        blocks: [
          {
            kind: "text",
            text: `${PROMISE.inspectionOpen} 블루투스·RF 반응이 있었지만 추적 장치가 아닌 것으로 확인된 상자는 바로 보내지 않고 크리에이터에게 수령 여부를 확인합니다.`,
          },
          {
            kind: "steps",
            items: [
              "사이드바 「지금 할 일」에 해당 상자가 표시됩니다. 발견된 물품과 「추적 장치 아님」 안내를 확인할 수 있습니다.",
              "「받을지 정하기」를 눌러 창을 열어 주세요. 보낸 팬·선물 종류·상자 번호·사무실 도착일·검수 결과·기한을 확인할 수 있습니다.",
              "「받기」 또는 「받지 않기」를 눌러 주세요.",
              "선택한 뒤에도 팬꾹이 처리하기 전까지는 「취소」를 눌러 선택을 되돌릴 수 있습니다.",
            ],
          },
          {
            kind: "list",
            items: [
              "「받기」를 고르면 다른 상자와 함께 보냅니다.",
              `「받지 않기」를 고르거나 검수가 완료된 때부터 ${CREATOR_CHECK_DAYS}일 안에 답하지 않으면 해당 상자를 팬에게 반송합니다.`,
            ],
          },
        ],
      },
      {
        id: "receiving",
        title: "선물 받기 일시 중단",
        blocks: [
          { kind: "text", text: "「계정 설정」에서 「받기 설정」 칸을 펼치면 「선물 받기」가 있습니다." },
          {
            kind: "steps",
            items: [
              "「받는 상태」에서 「쉬는 중」을 고르면 「다시 받는 날」을 꼭 골라야 합니다. 내일부터 1년 안에서 고를 수 있습니다.",
              "「선물 받기 설정 저장」을 눌러 주세요.",
            ],
          },
          {
            kind: "list",
            items: [
              "쉬는 동안에는 새 선물을 받지 않습니다. 크리에이터 페이지에는 쉬는 중이라는 안내가 표시됩니다.",
              "다시 받는 날 0시부터는 자동으로 선물을 다시 받습니다.",
              "쉬는 동안에도 이미 등록된 선물은 승인하거나 받지 않기를 선택할 수 있습니다.",
            ],
          },
          { kind: "text", text: "「프로필 수정」의 「프로필」 탭에서 「생일과 기념일」을 등록할 수 있습니다." },
          {
            kind: "list",
            items: [
              `등록하면 크리에이터 페이지에 ${DDAY_WINDOW_DAYS}일 전부터 D-day가 표시됩니다. 연도는 입력하지 않습니다.`,
              `기념일 ${ANNIVERSARY_MARK_DAYS}일 전부터는 팬이 「기념일 선물」 표시를 붙여 보낼 수 있습니다.`,
            ],
          },
        ],
      },
      {
        id: "hard-items",
        title: "받기 어려운 선물",
        blocks: [
          { kind: "text", text: "당분간 받기 어려운 선물 종류를 크리에이터 페이지에 한 줄로 안내할 수 있습니다. 직접 문장을 작성하는 대신 선택한 내용에 맞는 안내 문구가 표시됩니다." },
          {
            kind: "steps",
            items: [
              "「계정 설정」의 「받기 설정」 칸 아래쪽에서 받기 어려운 선물 종류를 하나 이상 선택해 주세요.",
              `「이유」를 선택해 주세요. ${quoteList(HARD_REASONS.map((r) => HARD_REASON_OPTION_LABEL[r]))} 가운데 하나입니다.`,
              `「기간」을 선택해 주세요. ${quoteList(HARD_PERIODS.map((p) => HARD_PERIOD_LABEL[p]))} 가운데 하나입니다.`,
              `「팬이 이 품목을 고르면」에서 「${HARD_ACTION_LABEL.notice}」나 「${HARD_ACTION_LABEL.block}」을 선택해 주세요.`,
              "미리보기에서 안내 내용을 확인한 뒤 저장해 주세요. 안내를 종료하려면 ‘해제’를 눌러 주세요.",
            ],
          },
          {
            kind: "list",
            items: [
              `「${HARD_ACTION_LABEL.notice}」를 고르면 팬이 결제 전에 안내를 보고 그대로 보낼 수도 있습니다. 「${HARD_ACTION_LABEL.block}」을 고르면 그 종류로는 선물을 보낼 수 없습니다.`,
              "기간은 저장일부터 계산합니다. 다시 저장하면 기간이 새로 시작되며, 기간이 끝나면 안내가 자동으로 해제됩니다.",
              "남은 기간은 크리에이터 본인에게만 표시됩니다.",
              `어느 쪽을 선택하더라도 ${PROMISE.approval}`,
            ],
          },
        ],
      },
      {
        id: "reply",
        title: "답장",
        blocks: [
          { kind: "text", text: "팬꾹에서 출고한 선물은 상자별로 답장을 남길 수 있습니다. 답장은 선택 사항입니다." },
          {
            kind: "steps",
            items: [
              "사이드바 「받기」의 「받은 선물」에서 상자 줄의 「답장 남기기」를 눌러 주세요.",
              `「짧은 답장 고르기」에서 정해진 문구 하나를 선택해 주세요. ${quoteList(REPLY_PHRASES.map((p) => REPLY_PHRASE_TEXT[p]))} 가운데 하나입니다.`,
              `더 하고 싶은 말이 있으면 「한 줄 더 쓰기」에 ${REPLY_LINE_MAX}자까지 입력해 주세요. 전화번호·이메일·인터넷 주소는 입력할 수 없습니다.`,
              "「답장 보내기」를 눌러 주세요. 답장 없이 받았다는 것만 알리려면 「답장 없이 확인만」을 눌러 주세요.",
            ],
          },
          {
            kind: "list",
            items: [
              "답장은 해당 선물을 보낸 팬에게만 전달됩니다.",
              "보낸 답장은 수정할 수 없고 삭제만 할 수 있습니다. 삭제하면 해당 상자에는 다시 답장할 수 없습니다.",
            ],
          },
        ],
      },
      {
        id: "access-log",
        title: "주소 열람 기록",
        blocks: [
          {
            kind: "steps",
            items: [
              "사이드바 「받기」의 「열람 기록」을 누르면 「주소 열람 기록」 화면이 열립니다.",
              "화면 위쪽에서 이번 달 승인 건수·주소 열람 횟수·재출력 횟수를 확인할 수 있습니다.",
              "아래 표에서는 주소를 열람한 시각·주문번호·비고(재출력 여부)를 최근 순으로 볼 수 있습니다.",
            ],
          },
          {
            kind: "list",
            items: [
              "주소는 승인과 검수가 모두 끝난 상자의 송장을 출력할 때만 열립니다.",
              `주소는 상자마다 첫 출력과 재출력을 합쳐 최대 ${MAX_DECRYPTS_PER_BOX}번까지 열 수 있습니다. 택배사와 연동된 뒤에는 택배사가 상자를 가져가면 남은 횟수가 있어도 더 이상 열 수 없습니다.`,
              "주소 열람 기록은 임의로 수정하거나 삭제할 수 없습니다.",
            ],
          },
        ],
      },
      {
        id: "revgift",
        title: "팬에게 보내기",
        blocks: [
          { kind: "text", text: "팬에게 보내기는 선물함을 열어 신청한 팬에게 팬꾹을 거쳐 선물을 보내는 기능입니다." },
          {
            kind: "steps",
            items: [
              `사이드바 「보내기」의 「팬에게 보내기」에서 「선물함 만들기」를 눌러 이름, 받을 인원(1~${BOX_CAPACITY_MAX}명), 공개 범위를 정해 주세요.`,
              "나를 팔로우한 팬이 받을 주소를 입력해 신청합니다. 크리에이터에게는 닉네임만 보입니다.",
              "선물함을 마감하고 팬마다 상자 크기를 고르면 예상 금액을 볼 수 있습니다.",
              "선물마다 번호 라벨을 붙이거나 닉네임을 적어 큰 상자에 함께 담고, 안내된 팬꾹 주소(선물함 번호 6자리 포함)로 보내 주세요.",
              `팬꾹이 선물을 하나씩 재서 명세서를 만들면 ${BOX_PAY_DUE_DAYS}일 안에 결제해 주세요. 미리 결제하지 않습니다. ${BOX_PAY_DUE_DAYS}일이 지나도 결제가 없으면 착불로 돌려보냅니다.`,
              "결제가 끝나면 팬꾹이 팬마다 따로 발송합니다.",
            ],
          },
          {
            kind: "rows",
            rows: [
              ...CHOSEN_TIERS.map((t) => ({
                title: TIER_NAME[t],
                fields: [
                  ["기준", `${TIER_RULE[t].sizeCm}cm · ${TIER_RULE[t].weightKg}kg`],
                  ["택배비", won(send.fees[t])],
                ] as const,
              })),
              { title: "서비스료", fields: [["금액", `팬마다 ${won(send.serviceFeeKrw)}`]] as const },
              {
                title: "초기 크리에이터 혜택",
                fields: [
                  [
                    "서비스료",
                    `현재 ${won(send.earlyFeeKrw)}. 채널 인증을 마친 순서로 ${send.earlyMaxRank}명, 한 달 ${send.earlyMonthlyLines}건까지입니다. 혜택 금액은 바뀔 수 있으며 정가보다 낮게 유지합니다.`,
                  ],
                ] as const,
              },
              {
                title: "제주·도서 할증",
                fields: [
                  ["제주", won(send.surcharge.jeju)],
                  ["도서", won(send.surcharge.island)],
                ] as const,
              },
              { title: "대형 초과", fields: [["요금", "개인접수(우체국 실비)"]] as const },
            ],
          },
          {
            kind: "list",
            items: [
              "금액은 명세서를 만들 때의 요금으로 계산합니다.",
              "큰 상자를 팬꾹으로 보내는 택배비는 크리에이터가 냅니다. 착불로 보내면 그 금액을 명세서에 더합니다.",
              "결제 후 출고 전에 보낼 수 없게 된 선물은 그 금액을 환불합니다.",
            ],
          },
        ],
      },
    ],
  };
}
