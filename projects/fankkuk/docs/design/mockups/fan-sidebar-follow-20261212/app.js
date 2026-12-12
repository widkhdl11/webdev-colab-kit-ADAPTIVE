/* 팬 사이드바 팔로우 구역 · 검색 자동완성 시안 (req-fankkuk-20261212-2, I1)
   주소 뒤 값:
     v=now|a|b|c        지금 운영 모습 / 시안 A·B·C
     v=ca|cb|cc         크리에이터 새 메뉴 시안(2026-12-12): ca 기록을 아래 작은 줄로 · cb 받기/보내기 접는 묶음 · cc 「선물 기록」 허브
     v=ca1|ca2          CA 의 아래쪽 줄을 다시 짠 변형: ca1 성격으로 나눔(기록 셋 + 팔로우한 크리에이터는 구역 아래) · ca2 선물 방향으로 붙임
     v=ca3              CA-1 바탕: 팔로우한 크리에이터 한 줄 + 「선물 기록」(또는 sub=2 「내역」) 소분류 세 줄을 「나를 팔로우한 팬」 아래로
     flag=1             「다른 크리에이터에게 선물」 플래그를 켠 모습(기본은 꺼짐 = 숨김)
     hub=1              cc 에서 「선물 기록」 화면을 연 모습(주 화면 칸)
     role=fan|creator   보는 사람
     f=0|2|many         팔로우한 크리에이터 수(0명 · 2명 · 17명)
     more=1             팔로우 구역 「더보기」 펼친 모습
     col=1              사이드바 접힘(64)
     drawer=1           768 이하 서랍 열림
     acc=gift,set       시안 B 에서 펼쳐 둘 묶음
     s=idle|results|empty|loading|kbd   검색 상태(입력 전 · 결과 있음 · 결과 없음 · 불러오는 중 · 키보드로 고르기)
     so=1               768 이하에서 검색 열린 모습
     pnl=1              비교 화면 칸(좁은 칸에서도 PC 사이드바 모양) · bare=1 도구 띠 숨김 · shot=1 도구 띠 숨김
   이름·주소는 모두 임시 값이다. 화면 아래 진회색 띠는 시안을 바꿔 보는 도구이고 화면 디자인이 아니다. */
(() => {
  const P = new URLSearchParams(location.search);
  const V0 = ["now", "a", "b", "c", "ca", "ca1", "ca2", "ca3", "cb", "cc"].includes(P.get("v")) ? P.get("v") : "a";
  const CV = ["ca", "ca1", "ca2", "ca3", "cb", "cc"].includes(V0) ? V0 : ""; // 크리에이터 새 시안은 팬 시안 A 뼈대(검색·구역 규칙 그대로)에 메뉴 구성만 다르다
  const V = CV ? "a" : V0;
  const role = CV || P.get("role") === "creator" ? "creator" : "fan";
  const flagOn = P.get("flag") === "1";
  const hubOn = CV === "cc" && P.get("hub") === "1";
  const fSel = ["0", "2", "many"].includes(P.get("f")) ? P.get("f") : "many";
  const sPre = ["idle", "results", "empty", "loading", "kbd"].includes(P.get("s")) ? P.get("s") : "";
  const root = document.documentElement;
  const pnl = P.get("pnl") === "1";
  if (pnl) root.classList.add("pnl");
  if (P.get("bare") === "1" || P.get("shot") === "1") root.classList.add("bare");
  root.dataset.v = V;
  if (CV) root.dataset.cv = CV;
  if (P.get("col") === "1") root.dataset.collapsed = "1";
  if (P.get("drawer") === "1") root.dataset.open = "1";

  const state = { more: P.get("more") === "1", zoneClosed: P.get("zone") === "0", all: false, acc: new Set((P.get("acc") || "").split(",").filter(Boolean)), q: "", loading: false, lockLoading: false, active: -1, open: false };
  const byId = Object.fromEntries(CREATORS.map((c) => [c.id, c]));
  const FOLLOW = (fSel === "0" ? [] : fSel === "2" ? FOLLOWING.slice(0, 2) : FOLLOWING).map((id) => byId[id]);
  const followed = new Set(FOLLOW.map((c) => c.id));
  const esc = (s) => s.replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);

  /* ── 아이콘(lucide 선 아이콘, 지금 앱과 같은 그림) ── */
  const P_ = {
    house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C9 3 12 8 12 8s3-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
    package: '<path d="M11 21.7a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    "clipboard-list": '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    "user-round": '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    "circle-user-round": '<path d="M18 20a6 6 0 0 0-12 0"/><circle cx="12" cy="10" r="4"/><circle cx="12" cy="12" r="10"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62L18.3 8.4A1 1 0 0 0 17.5 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    "list-checks": '<path d="m3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8"/>',
    eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
    "package-plus": '<path d="M16 16h6M19 13v6M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14M3.3 7 12 12l8.7-5M12 22V12"/>',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    menu: '<path d="M4 5h16M4 12h16M4 19h16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    "layout-grid": '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  };
  const ico = (k, cls = "") => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P_[k]}</svg>`;

  /* ── 메뉴 칸 ── */
  const M = {
    home: { l: "홈", i: "house", cur: 1 }, todo: { l: "지금 할 일", i: "clipboard-list", b: role === "fan" ? 3 : 2 },
    send: { l: "선물 보내기", i: "gift" }, sent: { l: "보낸 선물", i: "package" }, recv: { l: "받은 선물", i: "mail" }, follow: { l: "팔로우한 크리에이터", i: "heart" },
    pedit: { l: "프로필 수정", i: "user-round" }, acct: { l: "계정 설정", i: "settings" },
    mypage: { l: "내 팬꾹", i: "circle-user-round" }, prog: { l: "선물 현황", i: "truck" }, appr: { l: "승인 내역", i: "list-checks" }, boxes: { l: "받은 선물", i: "package" },
    log: { l: "열람 기록", i: "eye" }, tofans: { l: "팬에게 보내기", i: "package-plus" }, hist: { l: "보낸 내역", i: "history" }, cset: { l: "내 팬꾹 설정", i: "user-round" },
    c2c: { l: "다른 크리에이터에게 선물", i: "gift" }, rec: { l: "선물 기록", i: "history" },
    giftbox: { l: "선물함", i: "package" }, set: { l: "설정", i: "settings" },
  };
  const isCur = (k) => (k === "home" ? !hubOn : k === "rec" ? hubOn : !!M[k].cur);
  const row = (k, ind) => { const it = M[k]; return `<li${ind ? ' class="ind"' : ""}><a href="#" data-tip="${it.l}"${isCur(k) ? ' aria-current="page"' : ""}>${ico(it.i)}<span class="sb-label">${it.l}</span>${it.b ? `<span class="badge"><span aria-hidden="true">${it.b}</span><span class="sr-only">${it.b}건</span></span>` : ""}</a></li>`; };
  const ul = (ks, cls = "") => `<ul${cls ? ` class="${cls}"` : ""}>${ks.map((k) => (k.endsWith(":i") ? row(k.slice(0, -2), true) : row(k))).join("")}</ul>`;
  const c2c = flagOn ? ["c2c"] : []; // 플래그가 꺼지면 줄이 없다(지금과 같음). 켜지면 「팬에게 보내기」 바로 아래
  const grp = (label, ks) => `<div class="sb-group"><span class="sb-group-t">${label}</span></div>${ul(ks)}`;
  const hr = () => "<hr>";

  /* ── 팔로우한 크리에이터 구역 ── */
  const SHOW = { a: 5, b: 8, c: 6 }[V];
  /* 크리에이터(CA·CB·CC)는 「나를 팔로우한 팬」 — 위 3명 선물 많이 보낸 순, 그 아래 섞은 순서. 5명 + 그 자리 더보기, 펼쳐도 10명까지 + 「전체 보기」(전체 목록 화면 = 새 화면) */
  const FAN_CAP = 10;
  function fanZone() {
    const list = (fSel === "0" ? [] : fSel === "2" ? FANS.slice(0, 2) : FANS);
    const tog = `<button class="fz-tog" type="button" data-act="zone" aria-expanded="${!state.zoneClosed}" aria-controls="fzList" aria-label="나를 팔로우한 팬 ${state.zoneClosed ? "펼치기" : "접기"}">${ico(state.zoneClosed ? "down" : "up")}</button>`;
    const head = `<div class="sb-group fz-head"><span class="sb-group-t"><a class="fz-t" href="#">나를 팔로우한 팬</a></span>${tog}</div>`;
    const cls = state.zoneClosed ? ' class="fz-closed"' : "";
    if (!list.length) return head + `<ul id="fzList"${cls}><li><a href="#" data-tip="내 팬꾹 링크 복사">${ico("user-round")}<span class="sb-label">내 팬꾹 링크 복사</span></a></li></ul>`;
    const many = fSel === "many";
    const shown = state.more ? list.slice(0, FAN_CAP) : list.slice(0, SHOW);
    const items = shown.map((c) => `<li><a class="fz-row" href="#" data-tip="${esc(c.name)}" title="${esc(c.name)}"><span class="av t${c.t}" aria-hidden="true">${esc(Array.from(c.name)[0])}</span><span class="sb-label">${esc(c.name)}</span></a></li>`).join("");
    const all = state.more && many ? `<li><a href="#" data-tip="전체 보기">${ico("layout-grid")}<span class="sb-label">전체 보기</span></a></li>` : "";
    const more = list.length > SHOW ? `<li class="fz-more"><button class="more" type="button" data-act="more" aria-expanded="${state.more}" data-tip="${state.more ? "접기" : "더보기"}">${ico(state.more ? "up" : "down")}<span class="sb-label">${state.more ? "접기" : "더보기"}</span></button></li>` : "";
    return head + `<ul id="fzList"${cls}>${items}${all}${more}</ul>`;
  }
  function zone() {
    if (CV) return fanZone();
    // 사용자 12-12 「a. 그런데 닫을 수도 있게」 — 구역 제목 줄 오른쪽 꺾쇠로 구역 전체를 접고 편다. 제목 글자는 목록 화면 링크 그대로
    const tog = `<button class="fz-tog" type="button" data-act="zone" aria-expanded="${!state.zoneClosed}" aria-controls="fzList" aria-label="팔로우한 크리에이터 ${state.zoneClosed ? "펼치기" : "접기"}">${ico(state.zoneClosed ? "down" : "up")}</button>`;
    const head = `<div class="sb-group fz-head"><span class="sb-group-t"><a class="fz-t" href="#">팔로우한 크리에이터</a></span>${tog}</div>`;
    if (!FOLLOW.length) return head + `<ul id="fzList"${state.zoneClosed ? ' class="fz-closed"' : ""}><li><a href="#" data-tip="크리에이터 찾기">${ico("search")}<span class="sb-label">크리에이터 찾기</span></a></li></ul>`;
    const shown = state.more ? FOLLOW : FOLLOW.slice(0, SHOW);
    const grid = V === "c";
    const items = shown.map((c) => `<li><a class="fz-row" href="#" data-tip="${esc(c.name)}" title="${esc(c.name)}"><span class="av t${c.t}${grid ? " xl" : ""}" aria-hidden="true">${esc(Array.from(c.name)[0])}</span><span class="sb-label">${esc(c.name)}</span></a></li>`).join("");
    const more = FOLLOW.length > SHOW
      ? `<li class="fz-more"><button class="more" type="button" data-act="more" aria-expanded="${state.more}" data-tip="${state.more ? "접기" : "더보기"}">${ico(state.more ? "up" : "down")}<span class="sb-label">${state.more ? "접기" : "더보기"}</span></button></li>` : "";
    return head + (grid ? `<div id="fzList"${state.zoneClosed ? ' class="fz-closed"' : ""}><ul class="fz-grid">${items}</ul><ul>${more}</ul></div>` : `<ul id="fzList"${state.zoneClosed ? ' class="fz-closed"' : ""}>${items}${more}</ul>`);
  }
  const acc = (key, label, icon, ks) => { const o = state.acc.has(key); return `<div class="acc"><button class="acc-h" type="button" data-act="acc" data-key="${key}" aria-expanded="${o}" aria-controls="acc-${key}" data-tip="${label}">${ico(icon)}<span class="sb-label">${label}</span>${ico(o ? "up" : "down", "chev")}</button><ul id="acc-${key}"${o ? "" : " hidden"}>${ks.map((k) => row(k)).join("")}</ul></div>`; };
  const iconRow = (ks) => `<ul class="ir">${ks.map((k) => { const it = M[k]; return `<li><a href="#" aria-label="${it.l}${it.b ? ` ${it.b}건` : ""}" title="${it.l}" data-tip="${it.l}"${it.cur ? ' aria-current="page"' : ""}>${ico(it.i)}${it.b ? `<span class="badge" aria-hidden="true">${it.b}</span>` : ""}</a></li>`; }).join("")}</ul>`;
  const foot = (ks) => `<div class="sb-foot"><ul>${ks.map((k) => `<li><a href="#" data-tip="${M[k].l}">${ico(M[k].i)}<span class="sb-label">${M[k].l}</span></a></li>`).join("")}</ul></div>`;

  /* ── 시안별 사이드바 ── */
  function navHtml() {
    const fan = role === "fan";
    if (V === "now") {
      return fan
        ? grp("기본", ["home", "todo"]) + grp("보내기", ["send", "sent", "follow"]) + grp("받기", ["recv"]) + grp("설정", ["pedit", "acct"])
        : ul(["mypage"]) + grp("기본", ["home", "prog", "todo"]) + grp("받기", ["appr", "boxes", "log"]) + grp("보내기", ["tofans", "follow", "hist"]) + grp("설정", ["cset", "acct"]);
    }
    if (CV === "ca3") return [ul(["mypage", "home", "prog", "todo", "boxes", "tofans", ...c2c], "big"), hr(), zone(), ul(["follow"], "sub"), hr(), grp(P.get("sub") === "2" ? "내역" : "선물 기록", ["appr", "hist", "log"])].join("");
    if (CV === "ca1") return [ul(["mypage", "home", "prog", "todo", "boxes", "tofans", ...c2c], "big"), hr(), ul(["appr", "hist", "log"], "sub"), hr(), zone(), ul(["follow"], "sub")].join("");
    if (CV === "ca2") return [ul(["mypage", "home", "prog", "todo", "boxes", "appr:i", "tofans", "hist:i", "follow:i", ...c2c], "big"), hr(), ul(["log"], "sub"), hr(), zone()].join("");
    if (CV === "ca") return [ul(["mypage", "home", "prog", "todo", "boxes", "tofans", ...c2c], "big"), hr(), ul(["appr", "log", "hist", "follow"], "sub"), hr(), zone()].join("");
    if (CV === "cb") return [ul(["mypage", "home", "prog", "todo"], "big"), hr(), acc("recv", "받기", "package", ["appr", "boxes", "log"]), acc("send", "보내기", "package-plus", ["tofans", ...c2c, "follow", "hist"]), hr(), zone()].join("");
    if (CV === "cc") return [ul(["mypage", "home", "todo", "boxes", "tofans", ...c2c, "rec"], "big"), hr(), zone()].join("");
    if (V === "a") {
      return fan
        ? [ul(["home", "todo", "send", "sent", "recv"]), hr(), zone()].join("")
        : [ul(["mypage"]), hr(), ul(["home", "prog", "todo"]), hr(), ul(["appr", "boxes", "log"]), hr(), ul(["tofans", "hist"]), hr(), zone()].join("");
    }
    if (V === "b") {
      return fan
        ? [ul(["home", "todo"]), hr(), zone(), hr(), acc("gift", "선물", "gift", ["send", "sent", "recv"]), acc("set", "설정", "settings", ["pedit", "acct"])].join("")
        : [ul(["mypage", "home", "prog", "todo"]), hr(), zone(), hr(), acc("recv", "받기", "package", ["appr", "boxes", "log"]), acc("send", "보내기", "package-plus", ["tofans", "hist"]), acc("set", "설정", "settings", ["cset", "acct"])].join("");
    }
    // c
    const rest = ["mypage", "prog", "appr", "log", "hist", "cset", "acct"];
    return fan
      ? [iconRow(["home", "todo", "send", "giftbox", "set"]), hr(), zone()].join("")
      : [iconRow(["home", "todo", "boxes", "tofans", "set"]), `<ul><li class="fz-more"><button class="more" type="button" data-act="all" aria-expanded="${state.all}" data-tip="전체 메뉴">${ico("layout-grid")}<span class="sb-label">전체 메뉴</span>${ico(state.all ? "up" : "down", "chev")}</button></li></ul>`, state.all ? ul(rest) : "", hr(), zone()].join("");
  }
  const footHtml = () => (V === "a" ? foot(role === "fan" ? ["pedit", "acct"] : ["cset", "acct"]) : "");
  const sidebarHtml = () => `<aside class="sidebar" id="sb" aria-label="${role === "fan" ? "팬" : "크리에이터"} 메뉴"><nav class="sb-nav" aria-label="내 메뉴"><div class="sb-plain">${navHtml()}</div></nav>${footHtml()}</aside><div class="sb-scrim" data-act="scrim"></div>`;

  /* ── 틀 ── */
  const app = document.getElementById("app");
  const logo = `<img src="assets/logo-mark.png" alt="" width="28" height="28" style="border-radius:var(--r-logo)">`;
  app.innerHTML = `<header class="gbar">
      <button class="icon-btn" id="menuBtn" type="button" aria-controls="sb" aria-expanded="true" aria-label="사이드바 접기">${ico("menu")}</button>
      <a class="logo" href="#" aria-label="팬꾹 홈">${logo}팬꾹</a>
      <div class="gs" id="gs">
        <form class="gSearch" role="search" action="#" onsubmit="return false">
          <button class="gs-back" id="sBack" type="button" aria-label="검색 닫기">${ico("back")}</button>${ico("search")}
          <input id="q" name="q" type="search" role="combobox" aria-label="크리에이터 검색" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="false" aria-controls="acList" placeholder="크리에이터 검색" autocomplete="off">
          <button class="gs-x" id="qx" type="button" aria-label="입력 지우기" hidden>${ico("x")}</button>
        </form>
        <div class="ac" id="ac" hidden></div>
      </div>
      <div class="gRight"><button class="icon-btn gSearchBtn" id="sBtn" type="button" aria-label="크리에이터 검색">${ico("search")}</button>
        <button class="gAcct" type="button" aria-label="하나님 계정 메뉴"><span class="sb-avatar" aria-hidden="true">하</span><span class="nm">하나님</span></button></div>
    </header>
    <div id="sbHost" style="display:contents">${sidebarHtml()}</div>
    ${hubOn
      ? `<main class="hm"><h1>선물 기록</h1><ul class="hub">${[["선물 현황", "보낸 선물이 어디쯤 가고 있는지 봅니다"], ["팔로우한 크리에이터", "내가 팔로우한 크리에이터 목록입니다"], ["승인 내역", "승인하거나 거절한 요청을 봅니다"], ["열람 기록", "내 선물함과 선물을 열어 본 기록입니다"], ["보낸 내역", "팬과 크리에이터에게 보낸 선물입니다"]].map(([t, d]) => `<li><a href="#"><b>${t}</b><span>${d}</span></a></li>`).join("")}</ul></main>`
      : `<main class="hm"><h1>홈</h1><div class="mine"></div><div class="row3"><i></i><i></i><i></i></div></main>`}`;

  const host = document.getElementById("sbHost");
  const menuBtn = document.getElementById("menuBtn");
  const mobile = () => matchMedia("(max-width: 768px)").matches && !pnl;
  function syncMenuBtn() {
    const m = mobile();
    const exp = m ? root.dataset.open === "1" : root.dataset.collapsed !== "1";
    menuBtn.setAttribute("aria-expanded", String(exp));
    menuBtn.setAttribute("aria-label", m ? (exp ? "메뉴 닫기" : "메뉴 열기") : exp ? "사이드바 접기" : "사이드바 펼치기");
  }
  function reSidebar(focusSel) { host.innerHTML = sidebarHtml(); if (focusSel) host.querySelector(focusSel)?.focus(); }

  /* ── 검색 ── */
  const q = document.getElementById("q"), ac = document.getElementById("ac"), qx = document.getElementById("qx"), gs = document.getElementById("gs");
  const MAX = V === "c" ? 8 : 6;
  function hl(s, term) {
    if (!term) return esc(s);
    const i = s.toLowerCase().indexOf(term.toLowerCase());
    return i < 0 ? esc(s) : esc(s.slice(0, i)) + "<b>" + esc(s.slice(i, i + term.length)) + "</b>" + esc(s.slice(i + term.length));
  }
  function find(term) {
    const t = term.trim().toLowerCase();
    const sc = (c) => (c.name.toLowerCase().startsWith(t) ? 0 : c.name.toLowerCase().includes(t) ? 1 : c.rom.includes(t) ? 2 : c.tags.some((g) => g.toLowerCase().includes(t)) ? 3 : 9);
    let r = CREATORS.map((c) => [sc(c), c]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || (followed.has(b[1].id) ? 1 : 0) - (followed.has(a[1].id) ? 1 : 0)).map(([, c]) => c);
    if (V === "c") r = [...r.filter((c) => followed.has(c.id)), ...r.filter((c) => !followed.has(c.id))];
    return r.slice(0, MAX);
  }
  function subLine(c, term) {
    const t = term.trim().toLowerCase();
    if (t && !c.name.toLowerCase().includes(t) && c.rom.includes(t)) return hl(c.rom, term.trim());
    return c.tags.map((g) => "#" + hl(g, t && c.tags.some((x) => x.toLowerCase().includes(t)) ? term.trim() : "")).join(" ");
  }
  let opts = [];
  function acHtml() {
    const term = state.q.trim();
    opts = [];
    if (!term) {
      if (V !== "b" || !FOLLOW.length) return "";
      const list = FOLLOW.slice(0, 6);
      list.forEach((c) => opts.push({ c }));
      return `<p class="ac-h">팔로우한 크리에이터</p><ul id="acList" role="listbox" aria-label="팔로우한 크리에이터">${list.map((c, i) => opt(c, i, "")).join("")}</ul>`;
    }
    if (state.loading) return `<p class="ac-msg" role="status">찾는 중입니다</p><ul id="acList" role="listbox" aria-busy="true" aria-label="자동완성"><li role="presentation" class="ac-sk"><i></i><i></i></li><li role="presentation" class="ac-sk"><i></i><i></i></li><li role="presentation" class="ac-sk"><i></i><i></i></li></ul>`;
    const res = find(term);
    res.forEach((c) => opts.push({ c }));
    opts.push({ all: true });
    let body = "";
    const f = res.filter((c) => followed.has(c.id)), o = res.filter((c) => !followed.has(c.id));
    if (V === "c" && f.length && o.length) {
      let n = 0;
      body = `<li role="presentation" class="ac-h">팔로우 중</li>${f.map((c) => opt(c, n++, term)).join("")}<li role="presentation" class="ac-h">크리에이터</li>${o.map((c) => opt(c, n++, term)).join("")}`;
    } else body = res.map((c, i) => opt(c, i, term)).join("");
    const allI = res.length;
    const all = `<li id="ac-o${allI}" role="option" class="ac-opt ac-all" data-i="${allI}" aria-selected="${state.active === allI}"><span class="ico-c">${ico("search")}</span><span class="ac-t"><span class="ac-n">‘${esc(term)}’ 검색</span></span></li>`;
    const msg = res.length ? "" : `<p class="ac-msg" role="status">‘${esc(term)}’에 맞는 크리에이터가 없습니다</p>`;
    return `${msg}<ul id="acList" role="listbox" aria-label="자동완성">${body}${all}</ul>`;
  }
  function opt(c, i, term) {
    const on = state.active === i;
    const pill = V === "b" && followed.has(c.id) ? `<span class="ac-pill">팔로우 중</span>` : "";
    return `<li id="ac-o${i}" role="option" class="ac-opt${on ? " on" : ""}" data-i="${i}" aria-selected="${on}"><span class="av ${V === "c" ? "" : "l"} t${c.t}" aria-hidden="true">${esc(Array.from(c.name)[0])}</span><span class="ac-t"><span class="ac-n" title="${esc(c.name)}">${hl(c.name, term.trim())}</span>${V === "c" ? "" : `<span class="ac-s">${subLine(c, term)}</span>`}</span>${pill}</li>`;
  }
  function drawAc() {
    const html = state.open && V !== "now" ? acHtml() : ""; // 지금 모습: 자동완성 없음(글자만 쓰고 보내면 크리에이터 찾기)
    ac.innerHTML = html;
    ac.hidden = !html;
    q.setAttribute("aria-expanded", String(!!html));
    if (html && opts[state.active]) q.setAttribute("aria-activedescendant", "ac-o" + state.active); else q.removeAttribute("aria-activedescendant");
    gs.classList.toggle("open", !!html || document.activeElement === q);
    qx.hidden = !state.q;
    document.querySelector("#ac .on, #ac [aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }
  let timer;
  q.addEventListener("input", () => {
    state.q = q.value; state.active = -1; state.open = true;
    clearTimeout(timer);
    state.loading = !!state.q.trim();
    if (state.loading && !state.lockLoading) timer = setTimeout(() => { state.loading = false; drawAc(); }, 220);
    drawAc();
  });
  q.addEventListener("focus", () => { state.open = true; drawAc(); });
  q.addEventListener("keydown", (e) => {
    const n = opts.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); state.open = true;
      if (!n) { drawAc(); return; }
      state.active = e.key === "ArrowDown" ? (state.active + 1) % n : (state.active - 1 + n) % n;
      drawAc();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (state.active >= 0) choose(state.active);
    } else if (e.key === "Escape") { state.open = false; state.active = -1; drawAc(); }
  });
  function choose(i) { const o = opts[i]; if (!o) return; if (o.c) state.q = q.value = o.c.name; state.open = false; state.active = -1; drawAc(); }
  ac.addEventListener("mousemove", (e) => { const li = e.target.closest("[data-i]"); if (li && +li.dataset.i !== state.active) { state.active = +li.dataset.i; ac.querySelectorAll("[role=option]").forEach((x) => { const on = +x.dataset.i === state.active; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); }); q.setAttribute("aria-activedescendant", "ac-o" + state.active); } });
  ac.addEventListener("mousedown", (e) => e.preventDefault());
  ac.addEventListener("click", (e) => { const li = e.target.closest("[data-i]"); if (li) choose(+li.dataset.i); });
  qx.addEventListener("click", () => { q.value = state.q = ""; state.loading = false; state.active = -1; state.open = true; drawAc(); q.focus(); });
  document.addEventListener("click", (e) => { if (!gs.contains(e.target) && !e.target.closest("#sBtn")) { state.open = false; drawAc(); } });
  document.getElementById("sBtn").addEventListener("click", () => { if (V === "now") return; root.classList.add("sopen"); state.open = true; q.focus(); drawAc(); });
  document.getElementById("sBack").addEventListener("click", () => { root.classList.remove("sopen"); q.value = state.q = ""; state.open = false; state.active = -1; drawAc(); });

  /* ── 사이드바 조작 ── */
  app.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const a = b.dataset.act;
    if (a === "zone") { state.zoneClosed = !state.zoneClosed; reSidebar('[data-act="zone"]'); }
    else if (a === "more") { state.more = !state.more; reSidebar('[data-act="more"]'); }
    else if (a === "all") { state.all = !state.all; reSidebar('[data-act="all"]'); }
    else if (a === "acc") { const k = b.dataset.key; state.acc.has(k) ? state.acc.delete(k) : state.acc.add(k); reSidebar(`[data-key="${k}"]`); }
    else if (a === "scrim") { delete root.dataset.open; syncMenuBtn(); }
  });
  menuBtn.addEventListener("click", () => {
    if (mobile()) { root.dataset.open === "1" ? delete root.dataset.open : (root.dataset.open = "1"); }
    else { root.dataset.collapsed === "1" ? delete root.dataset.collapsed : (root.dataset.collapsed = "1"); }
    syncMenuBtn();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.dataset.open === "1") { delete root.dataset.open; syncMenuBtn(); menuBtn.focus(); } });
  addEventListener("resize", syncMenuBtn);
  syncMenuBtn();

  /* ── 시안 도구 띠 ── */
  const link = (o) => { const p = new URLSearchParams({ v: CV || V0, role, f: fSel, ...(flagOn ? { flag: "1" } : {}), ...(hubOn ? { hub: "1" } : {}), ...(state.acc.size ? { acc: [...state.acc].join(",") } : {}), ...(state.more ? { more: "1" } : {}), ...(state.zoneClosed ? { zone: "0" } : {}), ...(root.dataset.collapsed === "1" ? { col: "1" } : {}), ...(sPre ? { s: sPre } : {}), ...o }); [...p].forEach(([k, v]) => v === "" && p.delete(k)); return "?" + p; };
  const grpL = (title, items) => `<span class="grp"><span>${title}</span>${items.map(([l, o, cur]) => `<a href="${link(o)}" aria-current="${!!cur}">${l}</a>`).join("")}</span>`;
  const colOn = root.dataset.collapsed === "1";
  app.insertAdjacentHTML("beforeend", `<nav class="tool" aria-label="시안 전환(시안 도구)">
    ${role === "creator"
      ? grpL("시안", [["지금", { v: "now", role: "creator" }, V0 === "now"], ["CA", { v: "ca" }, CV === "ca"], ["CA-1", { v: "ca1" }, CV === "ca1"], ["CA-2", { v: "ca2" }, CV === "ca2"], ["CA-3", { v: "ca3" }, CV === "ca3"], ["CB", { v: "cb" }, CV === "cb"], ["CC", { v: "cc" }, CV === "cc"]]) + grpL("다른 크리에이터에게 선물", [["꺼짐", { flag: "" }, !flagOn], ["켜짐", { flag: "1" }, flagOn]]) + (CV === "cb" ? grpL("접는 묶음", [["접힘", { acc: "" }, !state.acc.size], ["펼침", { acc: "recv,send" }, state.acc.size > 0]]) : "") + (CV === "cc" ? grpL("화면", [["홈", { hub: "" }, !hubOn], ["선물 기록", { hub: "1" }, hubOn]]) : "")
      : grpL("시안", [["지금", { v: "now" }, V === "now"], ["A", { v: "a" }, V === "a"], ["B", { v: "b" }, V === "b"], ["C", { v: "c" }, V === "c"]])}
    ${grpL("보는 사람", [["팬", { role: "fan", ...(CV ? { v: "a" } : {}) }, role === "fan"], ["크리에이터", { role: "creator" }, role === "creator"]])}
    ${grpL(CV ? "팔로우한 팬" : "팔로우", [["0명", { f: "0", more: "" }, fSel === "0"], ["2명", { f: "2", more: "" }, fSel === "2"], [CV ? "수천 명" : "17명", { f: "many" }, fSel === "many"]])}
    ${grpL("팔로우 구역", [["열림", { zone: "" }, !state.zoneClosed], ["닫힘", { zone: "0" }, state.zoneClosed]])}
    ${grpL("더보기", [["접힘", { more: "" }, !state.more], ["펼침", { more: "1" }, state.more]])}
    ${grpL("사이드바", [["펼침 240", { col: "" }, !colOn], ["접힘 64", { col: "1" }, colOn]])}
    ${grpL("검색", [["없음", { s: "" }, !sPre], ["입력 전", { s: "idle" }, sPre === "idle"], ["결과", { s: "results" }, sPre === "results"], ["결과 없음", { s: "empty" }, sPre === "empty"], ["불러오는 중", { s: "loading" }, sPre === "loading"], ["키보드", { s: "kbd" }, sPre === "kbd"]])}
    <a href="compare.html?role=${role}&f=${fSel}" style="margin-left:auto">시안 나란히 보기</a></nav>`);

  /* ── 상태 미리 정하기 ── */
  if (P.get("so") === "1" && V !== "now") root.classList.add("sopen");
  if (sPre) {
    state.q = { idle: "", results: "달", empty: "쿠키몬스터", loading: "달", kbd: "달" }[sPre];
    q.value = state.q; state.open = true;
    if (sPre === "loading") { state.loading = true; state.lockLoading = true; }
    if (sPre === "kbd") state.active = 1;
    if (sPre === "idle" && V === "b") state.active = -1;
    drawAc();
    if (!pnl || true) q.focus({ preventScroll: true });
    drawAc();
  }
})();
