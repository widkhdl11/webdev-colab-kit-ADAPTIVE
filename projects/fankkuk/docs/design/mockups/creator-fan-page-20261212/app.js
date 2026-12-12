/* 크리에이터가 보는 팬 공개 프로필 · 팔로워 전체 목록 시안 (req-fankkuk-20261212-4, I1 — 사용자 방향 변경 반영)
   사용자 원문: 「아니 별도의 페이지가 아니라 그냥 해당 크리 상세 페이지로 이동하게 해라」 → 팬 프로필 한 장(크리에이터 상세 페이지와 같은 모양). 선물·답장 기록은 모으지 않는다.
   링크 뒤 값:
     v=p|list         팬 공개 프로필 · 팔로워 전체 목록
     s=full|empty|max|gone   모두 등록 · 아무것도 등록 안 함 · 닉네임·소개 최대 길이 · 볼 수 없음(없는 화면)
     n=0|40|2486      팔로워 수 · q=찾는 말 · so=gifts|name 순서 · p=쪽
     drawer=1         768 이하에서 서랍 열림 · bare=1 도구 띠 숨김
   이름은 모두 임시 값이다. 화면 아래 진회색 띠는 시안을 바꿔 보는 도구이고 화면 디자인이 아니다. */
(() => {
  const P = new URLSearchParams(location.search);
  const pick = (k, list, d) => (list.includes(P.get(k)) ? P.get(k) : d);
  const V = pick("v", ["p", "list"], "p");
  const S = pick("s", ["full", "empty", "max", "gone"], "full");
  const N = Number(pick("n", ["0", "40", "2486"], "2486"));
  const root = document.documentElement;
  if (P.get("bare") === "1") root.classList.add("bare");
  if (P.get("drawer") === "1") root.dataset.open = "1";
  const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
  const nf = (n) => n.toLocaleString("ko-KR");
  // 닉네임 최대 12자(NICKNAME_MAX, src/entities/session/model/nickname-rule.ts) · 자기소개 최대 100자(FAN_INTRO_MAX, src/entities/fan/model/fan-profile.ts)
  const link = (o) => { const q = new URLSearchParams({ v: V, s: S, ...(P.get("bare") ? { bare: "1" } : {}), n: String(N), ...o }); [...q].forEach(([k, v]) => (v === "" || v == null) && q.delete(k)); return "?" + q; };

  const ICON = {
    house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C9 3 12 8 12 8s3-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    package: '<path d="M11 21.7a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    circle: '<path d="M18 20a6 6 0 0 0-12 0"/><circle cx="12" cy="10" r="4"/><circle cx="12" cy="12" r="10"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62L18.3 8.4A1 1 0 0 0 17.5 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    checks: '<path d="m3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8"/>',
    eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
    plus: '<path d="M16 16h6M19 13v6M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14M3.3 7 12 12l8.7-5M12 22V12"/>',
    hist: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    menu: '<path d="M4 5h16M4 12h16M4 19h16"/>',
    back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  };
  const ico = (k, c = "") => `<svg class="ico ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
  const face = (cls) => `<img class="face ${cls}" src="assets/cat-silhouette.webp" alt="">`;

  /* ── 사이드바(맥락용 — 팬별 화면은 크리에이터 화면 틀 안에 놓인다) ── */
  const FOL = window.FOLLOWER_SETS[40];
  const curNick = () => { const c = window.FAN_CASES[S]; return c ? c.nick : ""; };
  const mrow = (l, i, cur, b) => `<li><a href="#" data-tip="${l}"${cur ? ' aria-current="page"' : ""}>${ico(i)}<span class="sb-label">${l}</span>${b ? `<span class="badge"><span aria-hidden="true">${b}</span><span class="sr-only">${b}건</span></span>` : ""}</a></li>`;
  const mul = (rows) => `<ul>${rows.join("")}</ul>`;
  function sidebar() {
    const fans = FOL.slice(0, 5).map((f) => {
      const cur = V === "p" && f.nick === curNick();
      return `<li><a class="fz-row" href="${link({ v: "p", s: "full" })}" data-tip="${esc(f.nick)}" title="${esc(f.nick)}"${cur ? ' aria-current="page"' : ""}>${face("")}<span class="sb-label">${esc(f.nick)}</span></a></li>`;
    }).join("");
    const all = `<li><a href="${link({ v: "list" })}" data-tip="전체 보기"${V === "list" ? ' aria-current="page"' : ""}>${ico("grid")}<span class="sb-label">전체 보기</span></a></li>`;
    return `<aside class="sidebar" id="sb" aria-label="크리에이터 메뉴"><nav class="sb-nav" aria-label="내 메뉴"><div class="sb-plain">
      ${mul([mrow("내 팬꾹", "circle")])}<hr>${mul([mrow("홈", "house"), mrow("선물 현황", "truck"), mrow("지금 할 일", "clip", false, 2)])}<hr>
      ${mul([mrow("승인 내역", "checks"), mrow("받은 선물", "package"), mrow("열람 기록", "eye")])}<hr>${mul([mrow("팬에게 보내기", "plus"), mrow("보낸 내역", "hist")])}<hr>
      <div class="sb-group fz-head"><span class="sb-group-t"><a class="fz-t" href="${link({ v: "list" })}">나를 팔로우한 팬</a></span></div>
      <ul>${fans}${all}</ul></div></nav>
      <div class="sb-foot"><ul>${mrow("내 팬꾹 설정", "user")}${mrow("계정 설정", "cog")}</ul></div></aside><div class="sb-scrim" data-act="scrim"></div>`;
  }

  /* ── 팬 공개 프로필 — 크리에이터 상세 페이지(src/widgets/creator-profile)와 같은 모양: 배경 면 + 걸친 흰 카드(사진 · 닉네임 · 가입일 · 소개) ── */
  function viewProfile(c) {
    const photo = c.photo ? `<img class="face photo" src="${c.photo}" alt="">` : `<img class="face photo" src="assets/cat-silhouette.webp" alt="">`;
    return `<div class="fpf"><div class="cover" aria-hidden="true">${c.bg ? `<img src="${c.bg}" alt="">` : ""}</div>
      <div class="fcol"><section class="head" aria-labelledby="fan-name"><div class="id">${photo}<div class="idText"><div class="nameLine"><h1 class="name" id="fan-name">${esc(c.nick)}</h1></div><p class="metaLine">가입 ${c.joined}</p>${c.intro ? `<p class="intro">${esc(c.intro)}</p>` : ""}</div></div></section></div></div>`;
  }
  function gone() {
    return `<div class="wrap"><div class="status"><h1>페이지를 찾을 수 없습니다</h1><p>페이지가 이동되거나 삭제되었을 수 있습니다.</p><div class="acts"><a class="btn" href="#">홈으로</a><a class="btn btn--line" href="#">고객센터</a></div></div></div>`;
  }

  /* ── 팔로워 전체 목록 ── */
  const stL = { q: P.get("q") || "", so: pick("so", ["gifts", "name"], "gifts"), p: Math.max(1, Number(P.get("p")) || 1) };
  const SIZE = 20;
  const SETS = window.FOLLOWER_SETS;
  function filtered() {
    const base = (SETS[N] || []).slice();
    const q = stL.q.trim().toLowerCase();
    const r = q ? base.filter((f) => f.nick.toLowerCase().includes(q)) : base;
    if (stL.so === "gifts") r.sort((a, b) => b.gifts - a.gifts || a.id - b.id);
    else r.sort((a, b) => a.nick.localeCompare(b.nick, "ko"));
    return r;
  }
  function pager(pages) {
    const p = stL.p;
    const b = (n, cls = "") => `<button class="pgb ${cls}" type="button" data-act="pg" data-p="${n}" aria-label="${n}쪽"${n === p ? ' aria-current="page"' : ""}>${n}</button>`;
    let h = `<button class="pgb" type="button" data-act="pg" data-p="${p - 1}"${p === 1 ? " disabled" : ""}>이전</button>`;
    h += b(1);
    if (p > 3) h += `<span class="gap hide-sm" aria-hidden="true">…</span>`;
    if (p > 2) h += b(p - 1, "hide-sm");
    if (p > 1 && p < pages) h += b(p);
    if (p < pages - 1) h += b(p + 1, "hide-sm");
    if (p < pages - 2) h += `<span class="gap hide-sm" aria-hidden="true">…</span>`;
    if (pages > 1) h += b(pages);
    h += `<button class="pgb" type="button" data-act="pg" data-p="${p + 1}"${p === pages ? " disabled" : ""}>다음</button>`;
    return `<nav class="pg" aria-label="쪽 이동">${h}</nav>`;
  }
  function results() {
    const all = filtered();
    const pages = Math.max(1, Math.ceil(all.length / SIZE));
    if (stL.p > pages) stL.p = pages;
    const rows = all.slice((stL.p - 1) * SIZE, stL.p * SIZE);
    const countTxt = stL.q.trim() ? `검색 결과 ${nf(all.length)}명` : `${nf(all.length)}명`;
    if (!all.length) return `<p class="sr-only" aria-live="polite">검색 결과 0명</p><div class="box box-empty"><h2>‘${esc(stL.q)}’에 맞는 팬이 없습니다</h2><button class="btn btn--line" type="button" data-act="clear">검색 지우기</button></div>`;
    return `<p class="count" aria-live="polite" id="cnt">${countTxt}</p><div class="box"><ul class="flist">${rows.map((f) => `<li><a class="frow" href="${link({ v: "p", s: "full" })}">${face("face--m")}<span class="tx"><span class="n">${esc(f.nick)}</span></span>${ico("right", "go")}</a></li>`).join("")}</ul></div>${pages > 1 ? pager(pages) : ""}`;
  }
  function viewList() {
    if (N === 0) return `<div class="wrap wrap--list"><div class="lhead"><h1>나를 팔로우한 팬</h1><span class="count">0명</span></div><div class="box box-empty"><h2>아직 나를 팔로우한 팬이 없습니다</h2><button class="btn" type="button">내 팬꾹 링크 복사</button></div></div>`;
    const sel = (v, l) => `<option value="${v}"${stL.so === v ? " selected" : ""}>${l}</option>`;
    return `<div class="wrap wrap--list"><div class="lhead"><h1>나를 팔로우한 팬</h1></div>
      <div class="lctl"><label class="fld">${ico("search")}<span class="sr-only">닉네임 검색</span><input id="lq" type="search" placeholder="닉네임 검색" value="${esc(stL.q)}" autocomplete="off"></label>
      <label><span class="sr-only">순서</span><select class="sel" id="ls">${sel("gifts", "선물 많은 순")}${sel("name", "닉네임순")}</select></label></div>
      <div id="res" style="display:grid;gap:var(--space-4)">${results()}</div></div>`;
  }

  /* ── 틀 ── */
  const app = document.getElementById("app");
  const logo = `<img src="assets/logo-mark.png" alt="" width="28" height="28" style="border-radius:var(--r-logo)">`;
  function main() {
    if (V === "list") return viewList();
    const c = window.FAN_CASES[S];
    return c ? viewProfile(c) : gone();
  }
  function tool() {
    const g = (t, items) => `<div class="grp"><span>${t}</span>${items.map(([l, o, on]) => `<a href="${link(o)}"${on ? ' aria-current="true"' : ""}>${l}</a>`).join("")}</div>`;
    return `<div class="tool">${g("화면", [["팬 프로필", { v: "p" }, V === "p"], ["팔로워 목록", { v: "list" }, V === "list"]])}${V === "list"
      ? g("팔로워 수", [["0명", { n: "0", p: "" }, N === 0], ["40명", { n: "40", p: "" }, N === 40], ["2,486명", { n: "2486", p: "" }, N === 2486]])
      : g("상태", [["모두 등록", { s: "full" }, S === "full"], ["아무것도 등록 안 함", { s: "empty" }, S === "empty"], ["최대 길이", { s: "max" }, S === "max"], ["볼 수 없음", { s: "gone" }, S === "gone"]])}</div>`;
  }
  app.innerHTML = `<header class="gbar"><button class="icon-btn" id="menuBtn" type="button" aria-controls="sb" aria-expanded="true" aria-label="사이드바 접기">${ico("menu")}</button><a class="logo" href="#" aria-label="팬꾹 홈">${logo}팬꾹</a>
    <div class="gRight"><button class="gAcct" type="button" aria-label="달그림자 계정 메뉴">${face("")}<span class="nm">달그림자</span></button></div></header>
    <div id="sbHost" style="display:contents">${sidebar()}</div><main id="main">${main()}</main>${tool()}`;
  document.title = V === "list" ? "나를 팔로우한 팬 · 시안" : "팬 프로필 · 시안";

  /* ── 동작 ── */
  const mobile = () => matchMedia("(max-width: 768px)").matches;
  const menuBtn = document.getElementById("menuBtn");
  const syncBtn = () => { const m = mobile(); const exp = m ? root.dataset.open === "1" : root.dataset.collapsed !== "1"; menuBtn.setAttribute("aria-expanded", String(exp)); menuBtn.setAttribute("aria-label", m ? (exp ? "메뉴 닫기" : "메뉴 열기") : exp ? "사이드바 접기" : "사이드바 펼치기"); };
  syncBtn(); if (mobile()) menuBtn.setAttribute("aria-expanded", String(root.dataset.open === "1"));
  menuBtn.addEventListener("click", () => { if (mobile()) root.dataset.open = root.dataset.open === "1" ? "" : "1"; else root.dataset.collapsed = root.dataset.collapsed === "1" ? "" : "1"; syncBtn(); });
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act]"); if (!t) return;
    const a = t.dataset.act;
    if (a === "scrim") { root.dataset.open = ""; syncBtn(); }
    if (a === "pg") { stL.p = Number(t.dataset.p); document.getElementById("res").innerHTML = results(); window.scrollTo({ top: 0 }); }
    if (a === "clear") { stL.q = ""; stL.p = 1; document.getElementById("lq").value = ""; document.getElementById("res").innerHTML = results(); document.getElementById("lq").focus(); }
  });
  const lq = document.getElementById("lq"), ls = document.getElementById("ls");
  if (lq) lq.addEventListener("input", () => { stL.q = lq.value; stL.p = 1; document.getElementById("res").innerHTML = results(); });
  if (ls) ls.addEventListener("change", () => { stL.so = ls.value; stL.p = 1; document.getElementById("res").innerHTML = results(); });
})();
