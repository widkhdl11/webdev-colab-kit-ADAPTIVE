/* 임시 데이터 — 지어낸 닉네임·날짜다. 실존 인물·실제 회원과 무관하다.
   팔로워 목록의 gifts(선물 수)는 「선물 많은 순」 순서를 만드는 값일 뿐 화면에 그리지 않는다(사이드바 순서 근거와 같다: 선물 횟수는 화면에 싣지 않음).
   요청서 3절 「빼는 것」에 든 값은 데이터에 아예 없다(노출 금지 목록은 notes.md). */
(() => {
  /* 팬 공개 프로필 상태. 크리에이터가 보는 값은 배경 사진·프로필 사진·닉네임·자기소개·가입일뿐이다.
     photo·bg 는 시안용 임시 그림이다(실제 회원 사진 아님). 없으면 사이트 기본 그림. gone: 나를 팔로우하지 않는 팬·정지·탈퇴한 팬 = 없는 화면 */
  const INTRO_100 = "겨울마다 손편지를 쓰고 방송을 보며 하루를 마무리하는 팬입니다. 좋아하는 노래가 나오면 따라 부르고 새 앨범은 가장 먼저 들어 봅니다. 오래오래 응원할게요, 항상 정말로 고마워요.";
  window.FAN_CASES = {
    full:  { nick: "별사탕", joined: "2025.03.14", intro: "노래 방송 보면서 하루를 마무리하는 팬입니다. 겨울마다 손편지를 보내요.", photo: "assets/fan-photo.svg", bg: "assets/fan-cover.svg" },
    empty: { nick: "구름빵", joined: "2026.11.28", intro: "", photo: null, bg: null },
    max:   { nick: "가나다라마바사아자차카타", joined: "2024.01.05", intro: INTRO_100, photo: "assets/fan-photo.svg", bg: "assets/fan-cover.svg" },
    gone:  null,
  };

  /* 팔로워 전체 목록 — 나를 팔로우하는 팬. 결정된 순서로 만든다(같은 링크 = 같은 목록) */
  const A = ["하늘", "별빛", "달빛", "구름", "솜사탕", "초코", "민트", "푸른", "새벽", "여름", "도토리", "오렌지", "라벤더", "고양이", "토끼", "다람쥐", "바다", "노을", "아침", "한밤"];
  const B = ["팬", "러버", "집사", "지기", "마음", "하루", "친구", "소녀", "정원", "산책", "서재", "일기", "빵집", "라떼", "우유", "별"];
  const SPECIAL = [["별사탕", 48], ["하루종일달빛", 31], ["민트라떼", 3], ["달빛아래노래하는고양이팬", 22], ["구름빵", 0], ["오렌지주스", 7]];
  function makeFollowers(n) {
    const out = []; const seen = new Set();
    SPECIAL.slice(0, n).forEach(([nick, gifts], i) => { seen.add(nick); out.push({ id: i, nick, gifts }); });
    let i = SPECIAL.length, k = 0;
    while (out.length < n) {
      const nick = A[(k * 7) % A.length] + B[(k * 5 + Math.floor(k / 20)) % B.length] + (k >= 320 ? String(1 + Math.floor(k / 320)) : "");
      k++;
      if (seen.has(nick)) continue;
      seen.add(nick);
      const gifts = (k * 37) % 11 === 0 ? 0 : (k * 13) % 9;
      out.push({ id: i++, nick, gifts });
    }
    return out;
  }
  window.FOLLOWER_SETS = { 0: [], 40: makeFollowers(40), 2486: makeFollowers(2486) };
})();
