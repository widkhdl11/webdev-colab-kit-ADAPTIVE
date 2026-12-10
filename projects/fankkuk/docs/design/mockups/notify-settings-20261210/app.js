// 알림 설정 시안 — 주소 뒤 값으로 경우를 고른다.
//   ?v=a|b|c|c2|c3  시안 (c2·c3 는 2026-12-11 추가 지시 3 — 사용자가 C 를 골라 C 를 바탕으로 둘 더)
//   &open=1         C3 의 묶음을 모두 펼친 채로 연다
//   &role=fan|creator
//   &off=1          「알림 받지 않기」(A·C) / 선물·배송 알림 전부 끔(B) 상태로 연다
//   &bare=1         상단 바·사이드바·전환 도구 없이 본문만(비교 화면 안에서 쓴다)
//   &shot=1         전환 도구만 감춘다(스크린샷용)
// 값은 shared.css 토큰만(notify.css). src/ 는 고치지 않았다.
(() => {
  const q = new URLSearchParams(location.search);
  const v = (q.get("v") || "a").toLowerCase();
  const role = q.get("role") === "creator" ? "creator" : "fan";
  const startOff = q.get("off") === "1";
  if (q.get("bare") === "1") document.documentElement.classList.add("bare");
  if (q.get("shot") === "1") document.documentElement.classList.add("shot");

  // 2026-12-11 추가 지시 1: 화면에 「(가정)」 표시를 두지 않는다. 어느 것이 가정인지는 notes.md 와 완료 보고에만 적는다
  const mine = window.NOTI.items.filter((i) => i.to === role || i.to === "both");
  const byCat = (c) => mine.filter((i) => i.cat === c);
  const name = role === "creator" ? "모모" : "하늘";
  const kakaoTo = "010-****-0000";
  const mailTo = role === "creator" ? "momo@example.com" : "haneul@example.com";

  // 시안마다 묶음 이름·설명
  const GROUPS = {
    a: {
      progress: { t: "기본 알림", d: "선물 진행 상황을 알려 드립니다." },
      request: { t: "특수 알림", d: "확인이나 답변이 필요할 때 보내 드립니다." },
      trouble: { t: "중요 알림", d: "선물에 문제가 생기면 보내 드립니다." },
    },
    b: {
      progress: { t: "선물·배송 알림", d: "" },
      must: { t: "필수 알림", d: "기한 안에 처리하거나 결과를 확인해야 하는 알림입니다." },
    },
    c: {
      progress: { t: "선물·배송 알림", d: "선물 진행 상황" },
      request: { t: "확인 요청 알림", d: "확인이나 답변이 필요할 때" },
      trouble: { t: "문제 발생 알림", d: "선물에 문제가 생겼을 때" },
    },
  };

  // ── 끌 수 없는 알림 ──
  // 2026-12-11 추가 지시 2: 모든 알림 줄에 켜고 끄는 스위치를 둔다. 끌 수 없게 할 알림은 사용자가 나중에 지정한다 —
  // 그때 data.js 의 그 알림 줄에 locked: true 를 붙이면 그 줄의 스위치가 켜진 채 비활성으로 바뀐다. 지금은 하나도 없다.
  // &lock=1(전환 띠 「비활성 예시 보기」)은 모양만 보려고 확인 요청·문제 발생 묶음을 예시로 잠근다. 정해진 것이 아니다
  const lockDemo = q.get("lock") === "1";
  const isLocked = (i) => !!i.locked || (lockDemo && i.cat !== "progress");
  const anyLocked = mine.some(isLocked);

  // ── 상태 ──
  const state = {
    ch: startOff && v !== "b" ? "off" : "kakao", // a: kakao|mail|off · b: kakao|mail
    sw: Object.fromEntries(mine.map((i) => [i.id, !(startOff && v === "b" && i.cat === "progress")])),
    batch: false, // 크리에이터 「한 번에 받기」 기본 꺼짐
    rowCh: { progress: startOff ? "off" : "kakao", request: "kakao", trouble: "kakao" }, // c · c3
    // c2: 알림마다 카카오톡(k)·이메일(m) 체크. 끌 수 없는 알림은 둘 다 체크된 채 고정
    chk: Object.fromEntries(mine.map((i) => [i.id, isLocked(i) ? { k: true, m: true } : { k: !(startOff && i.cat === "progress"), m: !(startOff && i.cat === "progress") }])),
  };
  // c3: 펼친 묶음(저장할 값이 아니라 화면 상태라 state 밖에 둔다)
  const openAll = q.get("open") === "1";
  const openState = { progress: openAll, request: openAll, trouble: openAll };
  const initial = JSON.stringify(state);
  let saved = initial;
  let savedNote = false;

  // ── 부품 ──
  // dis: 누를 수 없음(aria-disabled — 키보드로는 닿아서 왜 못 끄는지 읽을 수 있다) · tag: 스위치 옆 짧은 표시
  const sw = (id, title, desc, on, extra = "", dis = false, tag = "") =>
    `<button class="swBtn ${extra}" type="button" role="switch" aria-checked="${on}"${dis ? ' aria-disabled="true"' : ""} data-sw="${id}" aria-labelledby="l-${id}">
      <span class="txt" id="l-${id}"><span class="k">${title}</span>${desc ? `<span class="sub">${desc}</span>` : ""}</span>${tag ? `<span class="lockTag">${tag}</span>` : ""}<span class="trk" aria-hidden="true"></span></button>`;
  // chOff: 수신 방법이 「받지 않기」라 이 줄이 가지 않는다(끌 수 없는 줄은 그래도 간다)
  const swRow = (i, chOff = false) => {
    const lock = isLocked(i);
    return `<li>${sw(i.id, i.name, i.when, lock ? true : chOff ? false : state.sw[i.id], "", lock || chOff, lock ? "끌 수 없음" : "")}</li>`;
  };
  const card = (list, chOff = false) =>
    `<div class="ncard"><ul class="rows">${list.map((i) => swRow(i, chOff)).join("")}</ul></div>`;
  const sec = (title, desc, body, note = "", id = "") =>
    `<section class="sec"${id ? ` id="${id}"` : ""}><div class="secHead"><h2 class="secT">${title}</h2>${desc ? `<p class="secD">${desc}</p>` : ""}</div>${body}${note ? `<p class="note">${note}</p>` : ""}</section>`;
  const pick = (val, title, desc) =>
    `<label class="pick"><input type="radio" name="ch" value="${val}"${state.ch === val ? " checked" : ""}><span class="dot" aria-hidden="true"></span><b>${title}</b><span class="d">${desc}</span></label>`;

  const mustChannelLine = () =>
    "끌 수 없는 알림은 카카오톡으로 보내 드리고, 카카오톡으로 보낼 수 없는 알림은 이메일로 보내 드립니다.";

  const batchSec = () =>
    role !== "creator"
      ? ""
      : sec("승인 요청 모아 받기", "", `<div class="ncard"><ul class="rows"><li>${sw("batch", "한 번에 받기", "승인 요청을 저녁 7시에 「승인 대기 N건」으로 모아 한 번에 보내 드립니다", state.batch)}</li></ul></div>`);

  // 수신 설정과 관계없이 가는 안내 — 묶음 제목 없이 마지막 묶음 아래 한 줄(추가 지시 1)
  const alwaysLine = () => window.NOTI.always[role];

  // ── 시안 A: 수신 방법 셋 중 하나 + 기본·특수·중요 세 묶음, 줄마다 스위치 ──
  function viewA() {
    const G = GROUPS.a;
    const off = state.ch === "off";
    const picks = `<fieldset class="picks" style="--n:3"><legend class="sr-only">알림 수신 방법</legend>
      ${pick("kakao", "카카오톡 알림", `${kakaoTo}으로 보내 드립니다`)}
      ${pick("mail", "이메일 알림", `${mailTo}으로 보내 드립니다`)}
      ${pick("off", "알림 받지 않기", "알림을 보내지 않습니다")}</fieldset>`;
    const outcome = off
      ? `<p class="outcome"><b>알림을 보내지 않습니다.</b> ${anyLocked ? `끌 수 없는 알림은 계속 발송됩니다. ${mustChannelLine()}` : "다시 받으려면 카카오톡 알림이나 이메일 알림을 선택해 주세요."}</p>`
      : "";
    const grp = (c, note = "") => (byCat(c).length ? sec(G[c].t, G[c].d, card(byCat(c), off), note) : "");
    return [sec("알림 수신 방법", "", picks + outcome), grp("progress"), grp("request"), batchSec(), grp("trouble", alwaysLine())].join("");
  }

  // ── 시안 B: 수신 방법 둘 중 하나 + 선물·배송 알림(전체 받기) + 필수 알림, 줄마다 스위치 ──
  function viewB() {
    const G = GROUPS.b;
    const prog = byCat("progress");
    const free = prog.filter((i) => !isLocked(i));
    const allOn = free.length > 0 && free.every((i) => state.sw[i.id]);
    const anyOn = free.some((i) => state.sw[i.id]);
    const picks = `<fieldset class="picks" style="--n:2"><legend class="sr-only">알림 수신 방법</legend>
      ${pick("kakao", "카카오톡 알림", `${kakaoTo}으로 보내 드립니다`)}
      ${pick("mail", "이메일 알림", `${mailTo}으로 보내 드립니다`)}</fieldset>`;
    const chName = state.ch === "mail" ? "이메일" : "카카오톡";
    const progCard = `<div class="ncard"><ul class="rows">
      <li>${sw("all", "전체 받기", anyOn ? "" : "모두 꺼져 있습니다", allOn, "master")}</li>
      ${prog.map((i) => swRow(i)).join("")}</ul></div>`;
    const offLine = anyOn || !free.length ? "" : `<p class="outcome"><b>선물·배송 알림을 모두 껐습니다.</b> 필수 알림은 아래 설정대로 계속 ${chName}으로 보내 드립니다.</p>`;
    const must = [...byCat("request"), ...byCat("trouble")];
    return [
      sec("알림 수신 방법", "", picks),
      prog.length ? sec(G.progress.t, "", progCard + offLine) : "",
      sec(G.must.t, G.must.d, card(must), alwaysLine()),
      batchSec(),
    ].join("");
  }

  // ── 시안 C: 알림 종류(줄) × 수신 방법(칸) 표, 종류 안의 알림마다 스위치 ──
  function viewC() {
    const G = GROUPS.c;
    const cats = ["progress", "request", "trouble"].filter((c) => byCat(c).length);
    const opt = (cat, val, label) =>
      `<label class="cOpt"><input type="radio" name="rc-${cat}" value="${val}" data-rc="${cat}"${state.rowCh[cat] === val ? " checked" : ""} aria-label="${G[cat].t} — ${label}"><span class="lb">${label}</span></label>`;
    const groups = cats.map((cat) => {
      const chOff = state.rowCh[cat] === "off";
      return `<div class="cGroup"><div class="cRow" role="radiogroup" aria-label="${G[cat].t}">
        <div class="cName"><b>${G[cat].t}</b><span>${G[cat].d}</span></div>
        <div class="cOpts">${opt(cat, "kakao", "카카오톡")}${opt(cat, "mail", "이메일")}${opt(cat, "off", "받지 않기")}</div></div>
        <ul class="cList rows">${byCat(cat).map((i) => swRow(i, chOff)).join("")}</ul></div>`;
    }).join("");
    const table = `<div class="ncard"><div class="cHead" aria-hidden="true"><span>알림 종류</span><span>카카오톡</span><span>이메일</span><span>받지 않기</span></div>${groups}</div>`;
    const offCats = cats.filter((c) => state.rowCh[c] === "off");
    const outcome = offCats.length
      ? `<p class="outcome"><b>${offCats.map((c) => G[c].t).join(", ")}은 보내지 않습니다.</b>${offCats.some((c) => byCat(c).some(isLocked)) ? " 그중 끌 수 없는 알림은 카카오톡으로 계속 보내 드립니다." : ""}</p>`
      : "";
    return [sec("알림 수신 방법", "", table + outcome, alwaysLine()), batchSec()].join("");
  }

  // ── 시안 C2: 알림 하나하나가 줄, 카카오톡·이메일이 칸인 체크 표 (추가 지시 3) ──
  //   묶음 제목 줄의 체크는 그 묶음 전체를 한 번에 체크·해제한다(일부만 켜져 있으면 「일부」 표시).
  //   둘 다 해제하면 그 알림은 받지 않는다. 기본값은 둘 다 체크 — 지금 운영 기본값이 카카오톡·이메일 둘 다 켬이다
  const CH = { k: "카카오톡 알림", m: "이메일 알림" };
  function viewC2() {
    const G = GROUPS.c;
    const cats = ["progress", "request", "trouble"].filter((c) => byCat(c).length);
    const box = (key, ch, on, dis, label, mixed = false) =>
      `<label class="c2Box"><input type="checkbox" data-c2="${key}" data-ch="${ch}"${on ? " checked" : ""}${dis ? " disabled" : ""}${mixed ? ' data-mixed="1"' : ""} aria-label="${label}"></label>`;
    const val = (i, ch) => state.chk[i.id][ch];
    const groups = cats.map((cat) => {
      const list = byCat(cat);
      const free = list.filter((i) => !isLocked(i));
      const head = ["k", "m"].map((ch) => {
        const n = list.filter((i) => val(i, ch)).length;
        return box(`g:${cat}`, ch, n === list.length, !free.length, `${G[cat].t} 전체 — ${CH[ch]}`, n > 0 && n < list.length);
      }).join("");
      const rows = list.map((i) => {
        const lock = isLocked(i);
        const none = !val(i, "k") && !val(i, "m");
        const tag = lock ? "끌 수 없음" : none ? "받지 않음" : "";
        return `<li class="c2Row"><div class="c2Name"><b>${i.name}${tag ? ` <span class="lockTag">${tag}</span>` : ""}</b><span>${i.when}</span></div>${["k", "m"].map((ch) => box(i.id, ch, val(i, ch), lock, `${i.name} — ${CH[ch]}`)).join("")}</li>`;
      }).join("");
      return `<div class="c2Group"><div class="c2Row c2Grp"><div class="c2Name"><b>${G[cat].t}</b><span>${G[cat].d}</span></div>${head}</div><ul class="c2List">${rows}</ul></div>`;
    }).join("");
    const table = `<div class="ncard c2"><div class="c2Head" aria-hidden="true"><span>알림</span><span>카카오톡</span><span>이메일</span></div>${groups}</div>`;
    const offN = mine.filter((i) => !state.chk[i.id].k && !state.chk[i.id].m).length;
    const outcome = offN
      ? `<p class="outcome"><b>알림 ${offN}개를 받지 않습니다.</b> 카카오톡과 이메일을 모두 해제한 알림입니다.</p>`
      : "";
    return [sec("알림 수신 방법", "", table + outcome, alwaysLine()), batchSec()].join("");
  }

  // ── 시안 C3: 알림 종류마다 한 줄(이름·받는 알림 수·수신 방법), 펼치면 알림별 스위치 (추가 지시 3) ──
  const chev = '<svg data-icon="line" class="ico c3Chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  function viewC3() {
    const G = GROUPS.c;
    const cats = ["progress", "request", "trouble"].filter((c) => byCat(c).length);
    const groups = cats.map((cat) => {
      const list = byCat(cat);
      const chOff = state.rowCh[cat] === "off";
      const onN = list.filter((i) => isLocked(i) || (!chOff && state.sw[i.id])).length;
      const sum = onN === 0 ? "받지 않음" : `${list.length}개 중 ${onN}개 받음`;
      const open = openState[cat];
      const opts = [["kakao", "카카오톡"], ["mail", "이메일"], ["off", "받지 않기"]]
        .map(([v2, l]) => `<option value="${v2}"${state.rowCh[cat] === v2 ? " selected" : ""}>${l}</option>`).join("");
      return `<div class="c3Grp"><div class="c3Row">
        <button class="c3Tog" type="button" data-open="${cat}" aria-expanded="${open}" aria-controls="c3-${cat}">${chev}<span class="c3Name"><b>${G[cat].t}</b><span>${sum}</span></span></button>
        <select class="field c3Sel" data-rc="${cat}" aria-label="${G[cat].t} 수신 방법">${opts}</select></div>
        <ul class="cList rows" id="c3-${cat}"${open ? "" : " hidden"}>${list.map((i) => swRow(i, chOff)).join("")}</ul></div>`;
    }).join("");
    const offCats = cats.filter((c) => state.rowCh[c] === "off");
    const outcome = offCats.length
      ? `<p class="outcome"><b>${offCats.map((c) => G[c].t).join(", ")}은 보내지 않습니다.</b>${offCats.some((c) => byCat(c).some(isLocked)) ? " 그중 끌 수 없는 알림은 카카오톡으로 계속 보내 드립니다." : ""}</p>`
      : "";
    return [sec("알림 수신 방법", "", `<div class="ncard c3">${groups}</div>` + outcome, alwaysLine()), batchSec()].join("");
  }

  // ── 그리기 ──
  const app = document.getElementById("app");
  const views = { a: viewA, b: viewB, c: viewC, c2: viewC2, c3: viewC3 };
  function render() {
    const dirty = JSON.stringify(state) !== saved;
    const bar = dirty
      ? `<div class="bar"><button class="btn btn--text btn--sm" type="button" data-act="undo">되돌리기</button><button class="btn" type="button" data-act="save">저장</button></div>`
      : savedNote ? `<p class="saved" role="status">저장되었습니다.</p>` : "";
    document.getElementById("nsBody").innerHTML = (views[v] || viewA)() + bar;
    document.querySelectorAll("[data-mixed]").forEach((e) => (e.indeterminate = true));
  }

  // 틀(상단 바·사이드바)은 로그인 뒤 틀 시안(signed-in-shell-20261209)과 같은 모양을 짧게 옮겼다
  const ico = (d) => `<svg data-icon="line" class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C9 3 12 8 12 8s3-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    bell: '<path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M3.26 15.33A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.67C19.41 13.96 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.41 5.96-2.74 7.33"/>',
    user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    menu: '<path d="M4 5h16M4 12h16M4 19h16"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  };
  const menu = role === "creator"
    ? [["house", "홈"], ["gift", "받은 선물"], ["user", "내 팬꾹 설정"], ["gear", "계정 설정"], ["bell", "알림 설정", 1]]
    : [["house", "홈"], ["gift", "보낸 선물"], ["gear", "계정 설정"], ["bell", "알림 설정", 1]];
  const shell = `<header class="gbar"><button class="icon-btn" type="button" aria-label="사이드바 접기">${ico(I.menu)}</button>
      <a class="logo" href="#" aria-label="팬꾹 홈"><img src="assets/logo-mark.png" alt="" width="28" height="28" style="border-radius:var(--r-logo)">팬꾹</a>
      <label class="gSearch">${ico(I.search)}<span>크리에이터 검색</span></label>
      <div class="gRight"><button class="gAcct" type="button"><span class="sb-avatar" aria-hidden="true">${name[0]}</span><span class="nm">${name}님</span></button></div></header>
    <aside class="sidebar" aria-label="메뉴"><nav class="sb-nav" aria-label="내 메뉴"><div class="sb-plain"><ul>${menu.map(([k, l, cur]) => `<li><a href="#"${cur ? ' aria-current="page"' : ""}>${ico(I[k])}<span class="sb-label">${l}</span></a></li>`).join("")}</ul></div></nav></aside>`;

  const link = (o) => { const p = new URLSearchParams({ v, role, ...(startOff ? { off: "1" } : {}), ...(lockDemo ? { lock: "1" } : {}), ...o }); [...p].forEach(([k, val]) => val === "" && p.delete(k)); return "?" + p; };
  const tool = `<nav class="tool" aria-label="시안 전환(시안 도구)">
      <span class="grp"><span>시안</span>${["a", "b", "c", "c2", "c3"].map((x) => `<a href="${link({ v: x })}" aria-current="${v === x}">${x.toUpperCase()}</a>`).join("")}</span>
      <span class="grp"><span>보는 사람</span><a href="${link({ role: "fan" })}" aria-current="${role === "fan"}">팬</a><a href="${link({ role: "creator" })}" aria-current="${role === "creator"}">크리에이터</a></span>
      <span class="grp"><span>상태</span><a href="${link({ off: "" })}" aria-current="${!startOff}">기본</a><a href="${link({ off: "1" })}" aria-current="${startOff}">${v === "b" ? "전부 끔" : "받지 않기"}</a></span>
      <span class="grp"><a href="${link({ lock: lockDemo ? "" : "1" })}" aria-current="${lockDemo}">비활성 예시 보기</a></span>
      <a class="cmp" href="compare.html?role=${role}${startOff ? "&off=1" : ""}${lockDemo ? "&lock=1" : ""}">C 시안 셋 나란히</a></nav>`;

  app.innerHTML = shell + `<main class="ns"><div class="nsCol"><header class="nsHead"><h1>알림 설정</h1></header><div class="nsBody" id="nsBody"></div></div></main>` + tool;
  render();

  // ── 조작 ──
  app.addEventListener("click", (e) => {
    const o = e.target.closest("[data-open]");
    if (o) { openState[o.dataset.open] = !openState[o.dataset.open]; render(); document.querySelector(`[data-open="${o.dataset.open}"]`).focus(); return; }
    const b = e.target.closest("[data-sw],[data-act]");
    if (!b || b.getAttribute("aria-disabled") === "true") return;
    if (b.dataset.act === "undo") { Object.assign(state, JSON.parse(saved)); savedNote = false; }
    else if (b.dataset.act === "save") { saved = JSON.stringify(state); savedNote = true; }
    else if (b.dataset.sw === "batch") state.batch = !state.batch;
    else if (b.dataset.sw === "all") { const free = byCat("progress").filter((i) => !isLocked(i)); const on = !free.every((i) => state.sw[i.id]); free.forEach((i) => (state.sw[i.id] = on)); }
    else state.sw[b.dataset.sw] = !state.sw[b.dataset.sw];
    if (!b.dataset.act) savedNote = false;
    render();
    const again = b.dataset.sw && document.querySelector(`[data-sw="${b.dataset.sw}"]`);
    if (again) again.focus();
  });
  app.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name === "ch") state.ch = t.value;
    else if (t.dataset.rc) state.rowCh[t.dataset.rc] = t.value;
    else if (t.dataset.c2) {
      const ch = t.dataset.ch;
      if (t.dataset.c2.startsWith("g:")) byCat(t.dataset.c2.slice(2)).filter((i) => !isLocked(i)).forEach((i) => (state.chk[i.id][ch] = t.checked));
      else state.chk[t.dataset.c2][ch] = t.checked;
    } else return;
    savedNote = false;
    render();
    if (t.dataset.c2) { document.querySelector(`[data-c2="${t.dataset.c2}"][data-ch="${t.dataset.ch}"]`)?.focus(); return; }
    if (t.tagName === "SELECT") { document.querySelector(`select[data-rc="${t.dataset.rc}"]`)?.focus(); return; }
    const again = document.querySelector(`input[name="${t.name}"][value="${t.value}"]`);
    if (again) again.focus();
  });
  window.__initial = initial;
})();
