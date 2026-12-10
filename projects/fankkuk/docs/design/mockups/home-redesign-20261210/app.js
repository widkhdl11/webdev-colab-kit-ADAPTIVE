/* 시안 전용 — 조작 줄과 더미 그리기. 사이트 로직이 아니다. 주소 ?sec=&v=&role=&bg=&photo=&todo=&n=&who=&nc= 로 상태가 열린다. */
(function () {
  var P = new URLSearchParams(location.search);
  var S = {
    sec: P.get("sec") || "home", v: P.get("v") || "1",
    role: P.get("role") || "fan", bg: P.get("bg") || "on", photo: P.get("photo") || "on", todo: P.get("todo") || "12",
    n: P.get("n") || "50", who: P.get("who") || "guest", nc: P.get("nc") || "normal", w: P.get("w") || "pc"
  };
  var FRAME = P.get("frame") === "1"; /* 모바일 틀(iframe) 안에서 열린 경우 — 조작 줄 숨김, 높이를 바깥에 알림 */
  if (FRAME) document.documentElement.classList.add("in-frame");
  var stage = document.getElementById("stage");
  var ctl = document.getElementById("ctl");

  var SEC = [["home", "로그인 후 메인"], ["early", "초기 크리에이터"], ["new", "신규 크리에이터"]];
  var VNAME = {
    home: [["1", "1 겹친 판형"], ["2", "2 사진 위 글자형"], ["3", "3 좌우 두 칸형"]],
    early: [["1", "1 가로 파스텔 카드"], ["2", "2 세로 파스텔 카드"], ["3", "3 큰 얼굴 두 칸"]],
    "new": [["1", "1 표지·얼굴 반걸침형"], ["2", "2 사진 덮개형"], ["3", "3 가로 줄형"]]
  };
  var GROUPS = [
    { key: "sec", label: "구역", opts: SEC },
    { key: "v", label: "시안", opts: function () { return VNAME[S.sec]; } },
    { key: "w", label: "폭", opts: [["pc", "PC"], ["m", "모바일 390"]] },
    { key: "role", label: "역할", opts: [["fan", "팬"], ["creator", "크리에이터"]], when: function () { return S.sec === "home"; } },
    { key: "bg", label: "배경 사진", opts: [["on", "있음"], ["off", "없음"]], when: function () { return S.sec === "home"; } },
    { key: "photo", label: "프로필 사진", opts: [["on", "있음"], ["off", "없음(기본 얼굴)"]], when: function () { return S.sec === "home"; } },
    { key: "todo", label: "지금 할 일", opts: [["12", "12건"], ["2", "2건"], ["0", "없음"]], when: function () { return S.sec === "home"; } },
    { key: "n", label: "참여 인원", opts: [["50", "50명(마감)"], ["37", "37명"], ["3", "3명"], ["0", "0명"]], when: function () { return S.sec === "early"; } },
    { key: "who", label: "보는 사람", opts: [["guest", "로그인 전"], ["in", "로그인 후"]], when: function () { return S.sec === "early"; } },
    { key: "nc", label: "값", opts: [["normal", "보통"], ["max", "최대 길이(닉네임 20자·팬덤 10자)"], ["nofan", "팬덤 이름 없음"]], when: function () { return S.sec === "new"; } }
  ];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var ICON = {
    chev: '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 18 6-6-6-6"/></svg>',
    gift: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>',
    left: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m15 18-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 18 6-6-6-6"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.9 3.5 5 6.6 5c2 0 3.7 1.1 5.4 3.2C13.7 6.1 15.4 5 17.4 5c3.1 0 4.9 2.9 3.8 6.1-1.7 4.8-9.2 9.4-9.2 9.4Z"/></svg>'
  };

  /* ── 구역 1 더미: 지금 코드가 보여 주는 값만(숫자 셋, 할 일 줄, 진행 중인 선물 줄, 초기 크리에이터 한 줄) ── */
  var DATA = {
    fan: {
      name: "하루", init: "하",
      stats: [["진행 중", 1], ["받은 선물", 0], ["보낸 선물", 3]],
      todo: [
        ["결제 대기", "별빛님께 보낼 선물", ""],
        ["추가 결제", "하늘님께 보낸 선물 · 상자 1", ""],
        ["미도착 상자 확인", "모모님께 보낸 선물 · 상자 2", ""],
        ["반송 주소 확인", "라온님께 보낸 선물 · 상자 1", ""],
        ["솔님이 보낸 선물 받기", "선물 수락 여부 선택", ""]
      ],
      progress: [
        ["별빛님께", "상자 2개 · 12월 7일 등록", "배송 중", "info"],
        ["하늘님께", "상자 1개 · 12월 3일 등록", "검수 중", "info"],
        ["모모님께", "상자 3개 · 11월 29일 등록", "결제 대기", "warn"]
      ],
      todoAll: "지금 할 일 모두 보기", progAll: "보낸 선물 모두 보기", progTitle: "진행 중인 선물", early: null
    },
    creator: {
      name: "모모", init: "모",
      stats: [["진행 중", 2], ["받은 선물", 14], ["보낸 선물", 1]],
      todo: [
        ["별빛님", "손뜨개 인형", "승인 대기"],
        ["배송지 등록", "선물을 받으려면 주소가 필요합니다", "등록 전"],
        ["하늘님", "편지와 엽서", "확인할 선물"],
        ["카카오톡 인증 알림 연결", "선물을 받으려면 연결이 필요합니다", "연결 전"],
        ["라온님", "앨범", "추가 결제"]
      ],
      progress: [
        ["별빛님", "손뜨개 인형", "승인 대기", "warn"],
        ["하늘님", "편지와 엽서", "배송 중", "info"]
      ],
      todoAll: "지금 할 일 모두 보기", progAll: "선물 현황 모두 보기", progTitle: "진행 중인 선물",
      early: ["초기 크리에이터 2번", "팬에게 보내기 서비스료 300원", "이번 달 27건 남음"]
    }
  };

  function av(cls, init, ring) {
    var photo = S.photo === "on";
    return photo
      ? '<img class="av ' + cls + (ring ? " ring" : "") + '" src="assets/cat-deadpan.webp" alt="" width="112" height="112">'
      : '<span class="av av--init ' + cls + (ring ? " ring" : "") + '" aria-hidden="true">' + esc(init) + "</span>";
  }
  function earlyLine(d) {
    if (!d.early) return "";
    return '<p class="early-line">' + d.early.map(function (t, i) { return "<span>" + (i === 0 ? "<b>" + esc(t) + "</b>" : esc(t)) + "</span>"; }).join("") + "</p>";
  }
  function statsHTML(d) {
    return '<ul class="stats" aria-label="내 선물 현황">' + d.stats.map(function (s) {
      return '<li><a href="#" aria-label="' + esc(s[0]) + " " + s[1] + '건"><span>' + esc(s[0]) + "</span><b>" + s[1] + "</b></a></li>";
    }).join("") + "</ul>";
  }
  function badge(text, tone) { return text ? '<span class="bd' + (tone ? " bd--" + tone : "") + '">' + esc(text) + "</span>" : ""; }
  function rowsHTML(items, withTone) {
    return '<ul class="rows">' + items.map(function (r) {
      var status = withTone ? badge(r[2], r[3]) : badge(r[2], "warn");
      return '<li><a class="row" href="#"><span class="w"><b>' + esc(r[0]) + "</b><span>" + esc(r[1]) + "</span></span>" + status + ICON.chev + "</a></li>";
    }).join("") + "</ul>";
  }
  function todoCount(d) { return +S.todo; }
  function todoRows(d) { return d.todo.slice(0, Math.min(5, todoCount(d))); }
  function todoBlock(d) {
    var n = todoCount(d);
    if (S.role === "fan" && n === 0) return "";
    var head = '<div class="lst-h"><h2 id="todo-t">' + (n > 0 ? "지금 할 일 " + n + "건" : "지금 할 일") + "</h2>" + (n > 0 ? '<a href="#">' + d.todoAll + " (" + n + "건)</a>" : "") + "</div>";
    var body = n > 0 ? rowsHTML(todoRows(d), false) : '<p class="empty-line"><span>지금 할 일이 없습니다.</span></p>';
    return '<section class="lst" aria-labelledby="todo-t">' + head + body + "</section>";
  }
  function progBlock(d, noTop) {
    var n = d.progress.length;
    return '<section class="lst"' + (noTop ? ' style="margin-top:0"' : "") + ' aria-labelledby="pg-t"><div class="lst-h"><h2 id="pg-t">' + d.progTitle + "</h2>" + '<a href="#">' + d.progAll + " (" + n + "건)</a></div>" + rowsHTML(d.progress, true) + "</section>";
  }

  function home() {
    var d = DATA[S.role], v = S.v, nm = d.name;
    var hi = '<h1 class="hi" id="hi">' + esc(nm) + "님, 반가워요</h1>";
    var out;
    if (v === "1") {
      var n = todoCount(d), rows = todoRows(d).slice(0, 2), cards = "";
      if (n > 0) {
        cards = rows.map(function (r) {
          return '<a class="tc" href="#"><span class="ic">' + ICON.gift + '</span><span class="w"><b>' + esc(r[0]) + "</b><span>" + esc(r[1]) + "</span></span>" + ICON.chev + "</a>";
        }).join("") + (n > 2 ? '<a class="tc-more" href="#">지금 할 일 ' + n + "건 모두 보기</a>" : '<a class="tc-more" href="#">지금 할 일 모두 보기</a>');
      } else if (S.role === "creator") {
        cards = '<p class="tc-none">지금 할 일이 없습니다.</p>';
      }
      out = '<section class="h1" aria-labelledby="hi"><div class="h1-band bgp" aria-hidden="true"></div>' +
        '<div class="h1-panel">' + av("av--xl", d.init, true) + '<div class="h1-who">' + hi + earlyLine(d) + "</div>" + statsHTML(d) + "</div>" +
        (cards ? '<div class="h1-todo" aria-label="지금 할 일">' + cards + "</div>" : "") + "</section>" + progBlock(d);
    } else if (v === "2") {
      out = '<section class="h2" aria-labelledby="hi"><div class="bgp" aria-hidden="true"></div><div class="h2-in">' + av("av--lg", d.init, false) +
        '<div class="h2-who">' + hi + earlyLine(d) + "</div>" + statsHTML(d) + "</div></section>" + todoBlock(d) + progBlock(d);
    } else {
      var td = todoBlock(d);
      var left = '<section class="h3-card" aria-labelledby="hi"><div class="h3-cover bgp" aria-hidden="true"></div><div class="h3-body">' + av("av--lg", d.init, false) +
        '<div class="h3-who">' + hi + earlyLine(d) + "</div>" + statsHTML(d) + "</div></section>";
      var right = td ? '<div class="h3-main">' + td.replace('class="lst"', 'class="lst" style="margin-top:0"') + "</div>" : '<div class="h3-main">' + progBlock(d, true) + "</div>";
      out = '<div class="h3">' + left + right + "</div>" + (td ? progBlock(d) : "");
    }
    return '<div data-bg="' + S.bg + '">' + out + "</div>";
  }

  /* ── 구역 2: 초기 크리에이터(최대 50명) ── */
  var NAMES = "하루 모모 새벽달 니샤 재현6256 도리 솔이 유라 라미 미나 별이 온유 다온 하람 서아 이든 나래 보라 지안 루나 세아 담이 해랑 아라 소율 고운 다솜 누리 휘파람 봄날 여름 가을 겨울 구름 노을 마루 바다 산들 아침 저녁 달빛 별빛 햇살 이슬 초롱 포도 딸기 복숭아 귤 사과".split(" ");
  var CH = [["유튜브", "인스타그램"], ["치지직", "버추얼"], ["SOOP"], ["유튜브"], ["알플레이", "유튜브"], ["SOOP", "X"]];
  var INTRO = ["매일 저녁 수다 방송을 해요.", "노래 방송을 해요.", "새벽에 이야기를 나눠요.", "", "게임하고 수다 떨어요."];
  function eList(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push({ name: NAMES[i], ch: CH[i % CH.length], intro: INTRO[i % INTRO.length], c: "var(--face-" + ((i % 6) + 1) + ")", photo: i === 1 });
    return a;
  }
  function faceEl(c, size, photo) {
    return photo ? '<img class="av ' + size + '" src="assets/cat.webp" alt="" width="56" height="56">' : '<span class="av av--init ' + size + '" style="background:var(--white)" aria-hidden="true">' + esc(c.name.charAt(0)) + "</span>";
  }
  function fwBtn() { return '<button class="fw" type="button">' + ICON.heart + "팔로우</button>"; }
  function chips(ch) { return ch.map(function (t) { return '<span class="ec-tag">' + esc(t) + "</span>"; }).join(""); }
  function eCard(c, v) {
    var nm = '<p class="ec-name"><a href="#" title="' + esc(c.name) + '">' + esc(c.name) + "</a></p>";
    if (v === "1") return '<li class="ec" style="--c:' + c.c + '"><div class="ec-top"><span class="ec-mark">초기 크리에이터</span>' + fwBtn() + '</div><div class="ec-bot">' + faceEl(c, "av--md", c.photo) + '<div class="ec-who">' + nm + '<div class="ec-tags">' + chips(c.ch) + "</div></div></div></li>";
    if (v === "2") return '<li class="ec" style="--c:' + c.c + '"><div class="ec-top">' + faceEl(c, "av--s56", c.photo) + fwBtn() + "</div>" + nm + '<p class="ec-intro">' + esc(c.intro) + '</p><div class="ec-tags">' + chips(c.ch) + "</div></li>";
    return '<li class="ec" style="--c:' + c.c + '"><div class="ec-face">' + (c.photo ? '<img src="assets/cat.webp" alt="" width="96" height="96">' : esc(c.name.charAt(0))) + '</div><div class="ec-main"><div class="ec-row">' + nm + fwBtn() + '</div><div class="ec-tags">' + chips(c.ch) + '</div><p class="ec-intro">' + esc(c.intro) + '</p><span class="ec-mark">초기 크리에이터</span></div></li>';
  }
  function facesHTML(list, n) {
    var shown = list.slice(0, 6);
    return '<div class="faces" aria-hidden="true">' + shown.map(function (c) { return faceEl(c, "av--s40", c.photo).replace('style="background:var(--white)"', 'style="background:' + c.c + '"'); }).join("") + (n > 6 ? '<span class="more">+' + (n - 6) + "</span>" : "") + "</div>";
  }
  function navHTML(id, withPager) {
    return '<div class="nav" data-nav="' + id + '"><button class="arrow" type="button" data-dir="-1" aria-label="이전" aria-disabled="true">' + ICON.left + "</button>" + (withPager ? '<span class="pager" aria-live="polite"><b data-cur>1</b> / <span data-tot>1</span></span>' : "") + '<button class="arrow" type="button" data-dir="1" aria-label="다음">' + ICON.right + "</button></div>";
  }
  function early() {
    var n = +S.n, v = S.v, list = eList(n), max = 50, left = max - n, full = n >= max, guest = S.who === "guest";
    var title = '<span class="eb-chip">오픈 이벤트</span><h2 class="eb-title" id="early-title">초기 크리에이터</h2><p class="eb-desc">팬꾹과 처음부터 함께하는 크리에이터 ' + max + "명입니다.</p>";
    var num = '<p class="eb-num"><b>' + n + "</b><span>/ " + max + "명 참여</span></p>";
    var leftPill = full ? "" : '<p class="eb-left">남은 자리 <b>' + left + "</b></p>";
    var join = (!full && guest) ? '<a class="btn-fill" href="#">내 팬꾹 만들기</a>' : "";
    var slot = full ? "" : '<li class="slot" data-empty><p>남은 자리 <b>' + left + '</b></p><p>다음 초기 크리에이터를 기다리고 있어요</p></li>';
    var cards = list.map(function (c) { return eCard(c, v); }).join("") + slot;
    var track = '<ul class="track" data-track tabindex="-1" aria-label="초기 크리에이터 카드 줄">' + cards + "</ul>";
    var toggle = '<button class="toggle" type="button" data-toggle aria-expanded="false">펼치기</button>';
    var body;
    if (v === "1") {
      body = '<div class="e1"><div class="e1-head">' + title + '</div><div class="e1-count">' + (n > 0 ? facesHTML(list, n) : "") + num + leftPill + "</div>" + (join ? '<div class="e1-join">' + join + "</div>" : "") + track +
        '<div class="e1-foot">' + navHTML("e", true) + toggle + "</div></div>";
    } else if (v === "2") {
      body = '<div class="e2"><div class="e2-head"><div>' + title + '</div><div class="e2-info">' + num + '<div class="row2">' + leftPill + join + "</div></div></div>" +
        '<div class="e2-bar">' + (n > 0 ? facesHTML(list, n) : "") + toggle + navHTML("e", true) + "</div>" + track + "</div>";
    } else {
      var pct = Math.round(n / max * 100);
      body = '<div class="e3"><div class="e3-head"><div>' + title + "</div>" + '<div class="nav-wrap">' + navHTML("e", true) + "</div></div>" +
        '<div class="e3-prog"><div class="line">' + num + '<div style="display:flex;gap:var(--space-3);align-items:center;flex-wrap:wrap">' + leftPill + join + toggle + '</div></div><div class="bar" role="progressbar" aria-label="초기 크리에이터 참여" aria-valuemin="0" aria-valuemax="' + max + '" aria-valuenow="' + n + '" aria-valuetext="' + n + " / " + max + '명 참여"><i style="width:' + pct + '%"></i></div></div>' + track + "</div>";
    }
    var deco = '<i class="eb-dot eb-dot--a" aria-hidden="true"></i><i class="eb-dot eb-dot--b" aria-hidden="true"></i><i class="eb-dot eb-dot--c" aria-hidden="true"></i>';
    return '<section class="eb" aria-labelledby="early-title">' + deco + body + "</section>";
  }

  /* ── 구역 3: 신규 크리에이터(닉네임 옆 팬덤 이름) ── */
  var LONGN = "하늘별빛바다구름노을새벽이슬강물바람숲길"; // 20자
  var LONGF = "하늘별빛바다구름노을"; // 10자
  var NEW = [
    ["니샤", "하이단", "유튜브|알플레이", "", 0], ["재현6256", "", "SOOP", "", 1], ["모모", "모모단", "유튜브|인스타그램", "노래 방송을 해요.", 2], ["새벽달", "새벽이들", "SOOP", "새벽에 이야기를 나눠요.", 3],
    ["하루", "하루들", "유튜브|치지직", "매일 저녁 수다 방송을 해요.", 4], ["도리", "도리도리", "치지직", "", 5], ["솔이", "솔방울", "유튜브", "게임하고 수다 떨어요.", 0], ["유라", "", "SOOP|X", "소소한 일상을 올려요.", 1],
    ["라미", "라미단", "인스타그램", "", 2], ["미나", "미나미", "유튜브", "음악 커버를 해요.", 3], ["별이", "별이네", "치지직|SOOP", "", 4], ["온유", "온유들", "유튜브", "그림 그리는 방송이에요.", 5]
  ];
  function ncList() {
    var a = NEW.map(function (r) { return { name: r[0], fan: r[1], ch: r[2].split("|"), intro: r[3], c: "var(--face-" + (r[4] + 1) + ")", photoBg: r[0] === "니샤", photo: r[0] === "니샤" || r[0] === "모모" }; });
    if (S.nc === "max") {
      a[0].name = LONGN; a[0].fan = LONGF; a[0].intro = "닉네임과 팬덤 이름이 가장 길 때의 카드입니다. 소개는 두 줄까지 보입니다.";
      a[1].name = LONGN; a[1].fan = "";
      a[2].fan = LONGF;
    }
    if (S.nc === "nofan") a.forEach(function (c) { c.fan = ""; });
    return a;
  }
  function fandom(c, i) {
    if (!c.fan) return "";
    var mark = i % 3 === 0 ? '<i aria-hidden="true"><img src="assets/paw.webp" alt="" width="14" height="14"></i>' : "";
    return '<span class="fd" style="--c:' + c.c + '" title="' + esc(c.fan) + '">' + mark + "<span>" + esc(c.fan) + "</span></span>";
  }
  function idr(c, i) { return '<div class="idr"><p class="nm"><a href="#" title="' + esc(c.name) + '">' + esc(c.name) + "</a></p>" + fandom(c, i) + "</div>"; }
  function nTags(c) { return '<div class="nc-tags">' + c.ch.map(function (t) { return '<span class="nc-tag">' + esc(t) + "</span>"; }).join("") + "</div>"; }
  function nFace(c, cls) {
    return c.photo ? '<img class="av ' + cls + '" src="assets/cat-silhouette.webp" alt="" width="48" height="48">' : '<span class="av av--init ' + cls + '" aria-hidden="true">' + esc(c.name.charAt(0)) + "</span>";
  }
  function ncCard(c, i, v) {
    var cover = c.photoBg ? "photo" : (i % 2 === 0 ? "art" : "tint");
    if (v === "1") return '<li class="nc-card n1"><div class="nc-cover ' + cover + '" style="--c:' + c.c + '" aria-hidden="true"></div><div class="who">' + nFace(c, "av--md") + idr(c, i) + "</div>" + nTags(c) + '<p class="nc-intro">' + esc(c.intro) + '</p><div class="nc-act">' + fwBtn() + "</div></li>";
    if (v === "2") return '<li class="nc-card n2"><div class="nc-cover ' + cover + '" style="--c:' + c.c + '" aria-hidden="true"></div><div class="who">' + nFace(c, "av--s40") + idr(c, i) + '</div><div class="nc-top">' + fwBtn() + "</div>" + nTags(c) + "</li>";
    return '<li class="nc-card n3"><div class="tile ' + cover + '" style="--c:' + c.c + '" aria-hidden="true">' + nFace(c, "av--s40") + '</div><div class="mainc">' + idr(c, i) + nTags(c) + '<p class="nc-intro">' + esc(c.intro) + '</p><div class="nc-act">' + fwBtn() + "</div></div></li>";
  }
  function newer() {
    var list = ncList(), v = S.v;
    var head = '<div class="nc-head"><div><h2 id="nc-t">신규 크리에이터</h2><p>최근에 내 팬꾹을 만든 크리에이터입니다.</p></div><div class="nc-tools"><a class="more-link" href="#">크리에이터 찾기</a>' + navHTML("n", true) + "</div></div>";
    return '<section class="nc" aria-labelledby="nc-t">' + head + '<ul class="track' + (v === "3" ? " n3t" : "") + '" data-track tabindex="-1" aria-label="신규 크리에이터 카드 줄">' + list.map(function (c, i) { return ncCard(c, i, v); }).join("") + "</ul></section>";
  }

  /* ── 조작 줄 · 그리기 · 슬라이드 ── */
  function drawCtl() {
    ctl.innerHTML = GROUPS.filter(function (g) { return !g.when || g.when(); }).map(function (g) {
      var opts = typeof g.opts === "function" ? g.opts() : g.opts;
      return '<div class="ctl-g" role="group" aria-label="' + g.label + '"><span>' + g.label + '</span><div class="ctl-seg">' + opts.map(function (o) {
        return '<button type="button" data-k="' + g.key + '" data-v="' + o[0] + '" aria-pressed="' + (S[g.key] === o[0]) + '">' + o[1] + "</button>";
      }).join("") + "</div></div>";
    }).join("");
  }
  function sync() { var q = new URLSearchParams(); Object.keys(S).forEach(function (k) { q.set(k, S[k]); }); history.replaceState(null, "", "?" + q.toString()); }
  function draw() {
    drawCtl();
    if (S.w === "m" && !FRAME) {
      var q = new URLSearchParams(); Object.keys(S).forEach(function (k) { q.set(k, S[k]); }); q.set("frame", "1");
      stage.innerHTML = '<div class="mframe-wrap"><p class="mframe-cap">390 폭 · 배경 사진은 모바일 자르기 틀과 같은 2:1</p><iframe class="mframe" title="모바일 390 폭 미리보기" src="?' + q.toString() + '"></iframe></div>';
      sync(); return;
    }
    stage.innerHTML = S.sec === "home" ? home() : S.sec === "early" ? early() : newer();
    wireTrack();
    if (!FRAME) sync();
  }
  function wireTrack() {
    var track = stage.querySelector("[data-track]");
    if (!track) return;
    var navs = stage.querySelectorAll("[data-nav]");
    var toggle = stage.querySelector("[data-toggle]");
    function metrics() {
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      var first = track.children[0];
      var cardStep = first ? first.getBoundingClientRect().width + gap : track.clientWidth;
      var per = Math.max(1, Math.floor((track.clientWidth + gap + 2) / cardStep));
      var tot = Math.max(1, Math.ceil(track.children.length / per));
      var atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      var cur = atEnd ? tot : Math.min(tot, Math.floor(Math.round(track.scrollLeft / cardStep) / per) + 1);
      return { page: per * cardStep, tot: tot, cur: cur };
    }
    function update() {
      var all = track.classList.contains("is-all");
      var m = metrics();
      navs.forEach(function (nv) {
        nv.hidden = all || m.tot <= 1;
        var c = nv.querySelector("[data-cur]"), t = nv.querySelector("[data-tot]");
        if (c) c.textContent = m.cur; if (t) t.textContent = m.tot;
        var prev = nv.querySelector('[data-dir="-1"]'), next = nv.querySelector('[data-dir="1"]');
        prev.setAttribute("aria-disabled", m.cur <= 1); next.setAttribute("aria-disabled", m.cur >= m.tot);
      });
      if (toggle) toggle.hidden = (m.tot <= 1 && !all);
    }
    navs.forEach(function (nv) {
      nv.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b || b.getAttribute("aria-disabled") === "true") return;
        var m = metrics(); track.scrollBy({ left: (+b.dataset.dir) * m.page, behavior: "smooth" });
      });
    });
    if (toggle) toggle.addEventListener("click", function () {
      var on = track.classList.toggle("is-all");
      toggle.setAttribute("aria-expanded", on); toggle.textContent = on ? "접기" : "펼치기"; track.scrollLeft = 0; update();
    });
    track.addEventListener("scroll", function () { window.requestAnimationFrame(update); });
    window.addEventListener("resize", update);
    update();
  }
  ctl.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-k]"); if (!b) return;
    S[b.dataset.k] = b.dataset.v;
    if (b.dataset.k === "sec") S.v = "1";
    draw();
  });
  window.addEventListener("message", function (e) {
    var fr = stage.querySelector(".mframe"); if (fr && e.data && e.data.mframeH) fr.style.height = e.data.mframeH + "px";
  });
  if (FRAME && window.ResizeObserver) new ResizeObserver(function () { parent.postMessage({ mframeH: document.documentElement.scrollHeight }, "*"); }).observe(document.body);
  draw();
})();
