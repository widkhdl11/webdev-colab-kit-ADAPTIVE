import s from "./fan-send-screens.module.css";

// 팬에게 보내기 소개(/fan-send)의 화면 설명 그림 셋 — 시안 fan-send-editorial-20261204 screens.css 를 옮겼다.
// 실제 선물함 목록·신청 모달·상자 선택 화면을 단순화한 그림이다. 이름·인원은 예시 값이고, 예상 금액은 실제 견적으로 읽히지 않게 숫자 없이 둔다.
// 그림 전체가 하나의 그림(role="img")이라 안의 글자는 읽기 프로그램이 읽지 않고 aria-label 한 줄만 읽는다.
// 크기는 그림 폭에 비례(cqw)해서 PC·휴대폰 어디서나 8:5 비율과 내부 배치가 같다.

const LOGO = "/images/logo-mark.png";

function Icon({ name }: { name: "home" | "gift" | "box" | "heart" | "user" }) {
  const d = {
    home: "m3 10 9-7 9 7v11H3Z M9 21v-8h6v8",
    gift: "M3 9h18v5H3z M5 14v7h14v-7 M12 9v12 M12 9C2 9 4 0 9 4l3 5c10 0 8-9 3-5Z",
    box: "m3 7 9-4 9 4v10l-9 5-9-5Z M3 7l9 5 9-5 M12 12v10 M7 5l9 5",
    heart: "M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5Z",
    user: "",
  }[name];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {name === "user" ? (
        <>
          <circle cx="12" cy="7" r="4" />
          <path d="M4 22v-3a8 8 0 0 1 16 0v3" />
        </>
      ) : (
        <path d={d} />
      )}
    </svg>
  );
}

function Frame({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`${s.browser} ${wide ? s.selection : ""}`} role="img" aria-label={label}>
      <div className={s.bar}>
        <i />
        <i />
        <i />
        <span>
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 5V3a3 3 0 0 1 6 0v2M2 5h8v7H2Z" />
          </svg>
          fankkuk.com
        </span>
      </div>
      <div className={s.page}>{children}</div>
    </div>
  );
}

function Sidebar({ active, account }: { active: string; account: string }) {
  return (
    <div className={s.sidebar}>
      <div className={s.brand}>
        <img src={LOGO} alt="" />
        <b>팬꾹</b>
      </div>
      <div className={s.nav}>
        <Icon name="home" />
        <span>홈</span>
      </div>
      <div className={s.nav}>
        <Icon name="box" />
        <span>선물 현황</span>
      </div>
      <div className={`${s.nav} ${s.active}`}>
        <Icon name="gift" />
        <span>{active}</span>
      </div>
      <div className={s.nav}>
        <Icon name="heart" />
        <span>팔로우</span>
      </div>
      <div className={s.account}>
        <Icon name="user" />
        <span>{account}</span>
      </div>
    </div>
  );
}

function GiftCard({ badge, name, count, closed }: { badge: string; name: string; count: string; closed?: boolean }) {
  return (
    <div className={`${s.card} ${closed ? s.cardClosed : ""}`}>
      <div className={s.lid}>
        <svg viewBox="0 0 48 24" aria-hidden="true">
          <path d="M24 13C18 3 6 1 3 7C1 12 6 17 24 14ZM24 13C30 3 42 1 45 7C47 12 42 17 24 14Z" />
        </svg>
      </div>
      <div className={s.cardBody}>
        <span className={s.badge}>{badge}</span>
        <b>{name}</b>
        <div className={s.count}>
          신청 인원 <strong>{count}</strong>
        </div>
        <div className={s.progress}>
          <i />
        </div>
        <small>공개 선물함</small>
      </div>
    </div>
  );
}

/** 크리에이터의 선물함 목록 — 오른쪽 위 「선물함 만들기」 */
export function ScreenBoxList() {
  return (
    <Frame label="팬꾹의 팬에게 보내기 메뉴, 오른쪽 위 선물함 만들기 버튼과 리본 모양 선물함 카드가 있는 화면 예시">
      <Sidebar active="팬에게 보내기" account="하루" />
      <div className={s.main}>
        <div className={s.titleRow}>
          <strong>팬에게 보내기</strong>
          <div className={`${s.button} ${s.create}`}>＋ 선물함 만들기</div>
        </div>
        <p className={s.desc}>팬들에게 전할 선물을 준비해 보세요.</p>
        <div className={s.tabs}>
          <b>내 선물함</b>
          <span>전체</span>
        </div>
        <div className={s.cards}>
          <GiftCard badge="신청 받는 중" name="하루의 선물함" count="8 / 20명" />
          <GiftCard badge="신청 마감" name="고마운 마음을 담아" count="12 / 12명" closed />
        </div>
      </div>
    </Frame>
  );
}

/** 팬의 신청 모달 1단계 — 받을 주소 */
export function ScreenApply() {
  return (
    <Frame label="팬꾹 선물함 페이지 위에 열린 선물함 신청 창. 3단계 중 첫 번째 받을 주소 입력 화면과 다음 버튼 예시">
      <Sidebar active="선물함" account="별빛" />
      <div className={s.main}>
        <div className={s.profile}>
          <img src={LOGO} alt="" />
          <span>하루</span>
        </div>
        <strong className={s.mainTitle}>하루의 선물함</strong>
        <p className={s.desc}>팬들에게 전하는 작은 선물</p>
        <div className={s.bgGift}>
          <Icon name="gift" />
        </div>
      </div>
      <div className={s.shade} />
      <div className={s.modal}>
        <div className={s.modalHead}>
          <strong>선물함 신청</strong>
          <span>×</span>
        </div>
        <div className={s.modalStep}>
          <b>1 / 3</b>
          <span>받을 주소</span>
        </div>
        <div className={s.track}>
          <i />
          <i />
          <i />
        </div>
        <div className={s.fieldLabel}>주소</div>
        <div className={`${s.field} ${s.search}`}>
          <span>주소를 검색해 주세요</span>
          <b>주소 찾기</b>
        </div>
        <div className={s.field}>상세주소</div>
        <div className={s.button}>다음</div>
      </div>
    </Frame>
  );
}

/** 마감한 선물함의 팬별 상자 선택 */
export function ScreenTiers() {
  return (
    <Frame label="팬꾹에서 마감된 하루의 선물함을 열고 팬별 상자 크기를 선택하는 화면 예시" wide>
      <Sidebar active="팬에게 보내기" account="하루" />
      <div className={s.main}>
        <div className={s.back}>‹ 선물함 목록</div>
        <div className={s.heading}>
          <strong>하루의 선물함</strong>
          <span className={s.closed}>마감</span>
        </div>
        <div className={s.selHead}>
          <b>
            상자 선택 <small>2명</small>
          </b>
          <span>전부 소형</span>
        </div>
        {(
          [
            ["별빛", "소형"],
            ["나무", "중형"],
          ] as const
        ).map(([fan, tier]) => (
          <div key={fan} className={s.fanRow}>
            <span>{fan}</span>
            <b>
              <Icon name="box" />
              {tier} <i>⌄</i>
            </b>
          </div>
        ))}
        <div className={s.estimate}>
          <span>예상 금액</span>
          <i />
        </div>
        <div className={s.selFoot}>
          <span>실측 후 금액이 확정됩니다.</span>
          <div className={s.button}>다음</div>
        </div>
      </div>
    </Frame>
  );
}
