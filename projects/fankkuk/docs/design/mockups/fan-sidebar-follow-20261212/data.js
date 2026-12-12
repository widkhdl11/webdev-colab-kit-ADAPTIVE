/* 임시 데이터 — 지어낸 크리에이터 이름이다. 실존 인물·실제 회원과 무관하다.
   t = 사진 자리 바탕색 번호(0~4, 파스텔 토큰 다섯 가지를 돌려 쓴다), rom = 로마자 이름, tags = 태그 */
window.CREATORS = [
  { id: 1, name: "하늘별", rom: "haneulbyeol", tags: ["버튜버", "게임"], t: 0 },
  { id: 2, name: "달그림자", rom: "dalgeurimja", tags: ["일러스트", "그림"], t: 1 },
  { id: 3, name: "달빛아래서노래하는고양이크리에이터입니다", rom: "dalbit-cat", tags: ["노래", "커버"], t: 2 },
  { id: 4, name: "모카빵집", rom: "mokabbangjip", tags: ["요리", "일상"], t: 3 },
  { id: 5, name: "서지우", rom: "seojiwoo", tags: ["노래", "기타"], t: 4 },
  { id: 6, name: "코코넛라떼", rom: "coconutlatte", tags: ["토크", "일상"], t: 0 },
  { id: 7, name: "푸른고래", rom: "pureungorae", tags: ["게임", "실황"], t: 1 },
  { id: 8, name: "온새미로", rom: "onsaemiro", tags: ["피아노", "음악"], t: 2 },
  { id: 9, name: "윤하루", rom: "yunharu", tags: ["먹방", "여행"], t: 3 },
  { id: 10, name: "별빛도서관", rom: "byeolbit-library", tags: ["낭독", "책"], t: 4 },
  { id: 11, name: "도토리숲", rom: "dotorisup", tags: ["뜨개", "공예"], t: 0 },
  { id: 12, name: "한여름밤", rom: "hanyeoreumbam", tags: ["기타", "노래"], t: 1 },
  { id: 13, name: "채이", rom: "chaei", tags: ["운동", "일상"], t: 2 },
  { id: 14, name: "구름언덕", rom: "gureumeondeok", tags: ["ASMR", "휴식"], t: 3 },
  { id: 15, name: "라온제나", rom: "raonjena", tags: ["버튜버", "토크"], t: 4 },
  { id: 16, name: "민트초코", rom: "mintchoco", tags: ["먹방", "디저트"], t: 0 },
  { id: 17, name: "아라", rom: "ara", tags: ["일러스트", "굿즈"], t: 1 },
  { id: 18, name: "새벽다람쥐", rom: "saebyeok-squirrel", tags: ["게임", "토크"], t: 2 },
  { id: 19, name: "달콤한오후", rom: "dalkomhan-ohu", tags: ["요리", "디저트"], t: 3 },
  { id: 20, name: "보름달토끼", rom: "boreumdal-rabbit", tags: ["버튜버", "노래"], t: 4 },
  { id: 21, name: "이든", rom: "eden", tags: ["피아노", "작곡"], t: 0 },
  { id: 22, name: "소나기", rom: "sonagi", tags: ["일상", "브이로그"], t: 1 },
];
/* 팔로우한 크리에이터 — 최근 팔로우한 순서(위가 최근). 17명. 세 번째가 20자 이름이다 */
window.FOLLOWING = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 22];
/* 크리에이터 사이드바 「나를 팔로우한 팬」 임시 데이터 — 지어낸 닉네임. 앞 3명은 나에게 선물을 보낸 횟수 순, 그 아래는 섞은 순서(고정). t = 사진 자리 바탕색 번호 */
window.FANS = [
  { name: "별사탕", t: 0 }, { name: "하루종일달빛", t: 1 }, { name: "민트라떼", t: 2 },
  { name: "구름빵", t: 3 }, { name: "오렌지주스", t: 4 }, { name: "새벽두시", t: 0 },
  { name: "푸딩러버", t: 1 }, { name: "고양이집사", t: 2 }, { name: "달콤한하루를보내는열렬한팬이에요", t: 3 }, { name: "솜사탕", t: 4 },
  { name: "초코우유", t: 0 }, { name: "여름밤", t: 1 }, { name: "하늘바라기", t: 2 }, { name: "도넛", t: 3 },
];
