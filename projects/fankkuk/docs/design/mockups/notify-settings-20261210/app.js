// 알림 설정 시안 — 주소 뒤 값으로 경우를 고른다.
//   ?v=a|b|c        시안
//   &role=fan|creator
//   &off=1          「알림 받지 않기」(A·C) / 선물 진행 소식 전부 끔(B) 상태로 연다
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

  const ASM = '<span class="asm">(가정)</span>';
  const mine = window.NOTI.items.filter((i) => i.to === role || i.to === "both");
  const byCat = (c) => mine.filter((i) => i.cat === c);
  const name = role === "creator" ? "모모" : "하늘";
  const kakaoTo = "010-****-0000";
  const mailTo = role === "creator" ? "momo@example.com" : "haneul@example.com";

  // 시안마다 묶음 이름·설명. asm = 이 시안이 정한 이름·설명이라 「(가정)」
  const GROUPS = {
    a: {
      progress: { t: "기본 알림", d: "선물이 진행될 때마다 보냅니다. 종류마다 끌 수 있습니다.", tAsm: false },
      request: { t: "특수 알림", d: "해 주셔야 할 일이 생겼을 때 보냅니다. 끌 수 없습니다.", tAsm: false },
      trouble: { t: "중요 알림", d: "선물에 문제가 생겼을 때 보냅니다. 끌 수 없습니다.", tAsm: false },
    },
    b: {
      progress: { t: "선물 진행 소식", d: "", tAsm: true },
      must: { t: "꼭 보내는 알림", d: "처리할 기한이 있거나 결과를 알려야 하는 알림이라 끌 수 없습니다.", tAsm: true },
    },
    c: {
      progress: { t: "선물 진행 소식", d: "선물이 진행될 때마다", tAsm: true },
      request: { t: "해 주셔야 할 일", d: "기한 안에 답해야 할 때 · 끌 수 없음", tAsm: true },
      trouble: { t: "문제가 생겼을 때", d: "선물에 문제가 생겼을 때 · 끌 수 없음", tAsm: true },
    },
  };
  // 그 시안에서 이 알림을 이 묶음에 넣은 것이 사용자·지시문이 아니라 이 시안의 판단이면 「(가정)」
  //   A: 기본 = 정리안의 「기본 알림」 목록, 특수·중요 = 사용자가 든 예 · B: 지시문의 목록 · C: 진행 소식은 B와 같은 목록, 나머지 두 줄은 A의 특수와 같은 예
  const itemAsm = (i) =>
    v === "a" ? (i.cat === "progress" ? !i.scopeBasic : !i.userA)
    : v === "b" ? !i.listB
    : i.cat === "progress" ? !i.listB : !i.userA;
  const tAsm = (g) => (g.tAsm ? ASM : "");

  // ── 상태 ──
  const state = {
    ch: startOff && v !== "b" ? "off" : "kakao", // a: kakao|mail|off · b: kakao|mail
    sw: Object.fromEntries(byCat("progress").map((i) => [i.id, !startOff])),
    batch: false, // 크리에이터 「한 번에 받기」 기본 꺼짐
    rowCh: { progress: startOff ? "off" : "kakao", request: "kakao", trouble: "kakao" }, // c
  };
  const initial = JSON.stringify(state);
  let saved = initial;
  let savedNote = false;

  // ── 부품 ──
  const sw = (id, title, desc, on, extra = "") =>
    `<button class="swBtn ${extra}" type="button" role="switch" aria-checked="${on}" data-sw="${id}" aria-labelledby="l-${id}">
      <span class="txt" id="l-${id}"><span class="k">${title}</span>${desc ? `<span class="sub">${desc}</span>` : ""}</span><span class="trk" aria-hidden="true"></span></button>`;
  const plainRow = (i) =>
    `<li><div class="nrow"><span class="txt"><span class="k">${i.name}${itemAsm(i) ? ASM : ""}</span><span class="sub">${i.when}</span></span></div></li>`;
  const swRow = (i, disabled) =>
    `<li>${sw(i.id, i.name + (itemAsm(i) ? ASM : ""), i.when, disabled ? false : state.sw[i.id], disabled ? "" : "")}</li>`;
  const sec = (title, desc, body, note = "", id = "") =>
    `<section class="sec"${id ? ` id="${id}"` : ""}><div class="secHead"><h2 class="secT">${title}</h2>${desc ? `<p class="secD">${desc}</p>` : ""}</div>${body}${note ? `<p class="note">${note}</p>` : ""}</section>`;
  const pick = (val, title, desc) =>
    `<label class="pick"><input type="radio" name="ch" value="${val}"${state.ch === val ? " checked" : ""}><span class="dot" aria-hidden="true"></span><b>${title}</b><span class="d">${desc}</span></label>`;

  const mustChannelLine = () =>
    `끌 수 없는 알림은 카카오톡으로 보내고, 카카오톡 알림이 없는 종류는 이메일로 보냅니다.${ASM}`;

  const batchSec = () =>
    role !== "creator"
      ? ""
      : sec("승인 요청 모아 받기" + ASM, "", `<div class="ncard"><ul class="rows"><li>${sw("batch", "한 번에 받기", "승인 요청을 바로 보내지 않고 저녁 7시에 「승인 대기 N건」 한 통으로 모아 보냅니다", state.batch)}</li></ul></div>`);

  const alwaysSec = () => {
    const list = window.NOTI.always[role].map(([n, a]) => n + (a ? ASM : "")).join(" · ");
    return sec("항상 보내는 안내", "", `<p class="note">${list}. 설정과 상관없이 보냅니다.</p>`);
  };

  // ── 시안 A: 받는 방법 셋 중 하나 + 묶음 셋 ──
  function viewA() {
    const G = GROUPS.a;
    const off = state.ch === "off";
    const picks = `<fieldset class="picks" style="--n:3"><legend class="sr-only">알림 받는 방법</legend>
      ${pick("kakao", "카카오톡으로 받기", `${kakaoTo}로 보냅니다`)}
      ${pick("mail", "이메일로 받기", `${mailTo}로 보냅니다`)}
      ${pick("off", "알림 받지 않기", "기본 알림을 보내지 않습니다")}</fieldset>`;
    const outcome = off ? `<p class="outcome"><b>기본 알림은 보내지 않습니다.</b> 특수 알림과 중요 알림은 끌 수 없어 계속 보냅니다. ${mustChannelLine()}</p>` : "";
    const prog = byCat("progress");
    const progCard = `<div class="ncard"><ul class="rows${off ? " off" : ""}">${prog.map((i) => (off ? plainRow(i) : swRow(i))).join("")}</ul></div>`;
    return [
      sec("알림 받는 방법", "", picks + outcome),
      prog.length ? sec(G.progress.t + tAsm(G.progress), off ? "받는 방법이 「알림 받지 않기」라 보내지 않습니다." : G.progress.d + ASM, progCard) : "",
      sec(G.request.t + tAsm(G.request), G.request.d + ASM, `<div class="ncard"><ul class="rows">${byCat("request").map(plainRow).join("")}</ul></div>`),
      batchSec(),
      sec(G.trouble.t + tAsm(G.trouble), G.trouble.d + ASM, `<div class="ncard"><ul class="rows">${byCat("trouble").map(plainRow).join("")}</ul></div>`),
      alwaysSec(),
    ].join("");
  }

  // ── 시안 B: 받는 곳 둘 중 하나 + 끌 수 있는 묶음(모두 받기 스위치) + 끌 수 없는 묶음 ──
  function viewB() {
    const G = GROUPS.b;
    const prog = byCat("progress");
    const allOn = prog.every((i) => state.sw[i.id]);
    const anyOn = prog.some((i) => state.sw[i.id]);
    const picks = `<fieldset class="picks" style="--n:2"><legend class="sr-only">알림 받는 곳</legend>
      ${pick("kakao", "카카오톡", `${kakaoTo}로 보냅니다`)}
      ${pick("mail", "이메일", `${mailTo}로 보냅니다`)}</fieldset>`;
    const chName = state.ch === "mail" ? "이메일" : "카카오톡";
    const progCard = `<div class="ncard"><ul class="rows">
      <li>${sw("all", "선물 진행 소식 모두 받기" + ASM, anyOn ? "" : "모두 꺼져 있습니다", allOn, "master")}</li>
      ${prog.map((i) => swRow(i)).join("")}</ul></div>`;
    const offLine = anyOn ? "" : `<p class="outcome"><b>선물 진행 소식을 모두 껐습니다.</b> 아래 꼭 보내는 알림은 그대로 ${chName}으로 보냅니다.${ASM}</p>`;
    const must = [...byCat("request"), ...byCat("trouble")];
    const mustCard = `<div class="ncard"><div class="cardHead"><span>${G.must.d}${ASM}</span></div><ul class="rows">${must.map(plainRow).join("")}</ul></div>`;
    return [
      sec("받는 곳", "", picks),
      prog.length ? sec(G.progress.t + tAsm(G.progress), "", progCard + offLine) : "",
      sec(G.must.t + tAsm(G.must), "", mustCard),
      batchSec(),
      alwaysSec(),
    ].join("");
  }

  // ── 시안 C: 묶음(줄) × 받는 곳(칸) 표 ──
  function viewC() {
    const G = GROUPS.c;
    const cats = ["progress", "request", "trouble"].filter((c) => byCat(c).length);
    const opt = (cat, val, label, locked) => {
      const dis = locked && val === "off";
      return `<label class="cOpt"><input type="radio" name="rc-${cat}" value="${val}" data-rc="${cat}"${state.rowCh[cat] === val ? " checked" : ""}${dis ? " disabled" : ""} aria-label="${G[cat].t} — ${label}${dis ? " (고를 수 없음)" : ""}"><span class="lb">${label}</span></label>`;
    };
    const groups = cats.map((cat) => {
      const locked = cat !== "progress";
      const items = byCat(cat).map((i) => `<li><b>${i.name}${itemAsm(i) ? ASM : ""}</b><span>${i.when}</span></li>`).join("");
      return `<div class="cGroup"><div class="cRow" role="radiogroup" aria-label="${G[cat].t}">
        <div class="cName"><b>${G[cat].t}${tAsm(G[cat])}</b><span>${G[cat].d}</span></div>
        <div class="cOpts">${opt(cat, "kakao", "카카오톡", locked)}${opt(cat, "mail", "이메일", locked)}${opt(cat, "off", "받지 않기", locked)}</div></div>
        <ul class="cList">${items}</ul></div>`;
    }).join("");
    const table = `<div class="ncard"><div class="cHead" aria-hidden="true"><span>묶음</span><span>카카오톡</span><span>이메일</span><span>받지 않기</span></div>${groups}</div>`;
    const off = state.rowCh.progress === "off";
    const outcome = off ? `<p class="outcome"><b>선물 진행 소식은 보내지 않습니다.</b> 「해 주셔야 할 일」과 「문제가 생겼을 때」는 끌 수 없어 고른 곳으로 계속 보냅니다.${ASM}</p>` : "";
    return [
      sec("묶음마다 받는 곳", "", table + outcome, `「받지 않기」는 선물 진행 소식에서만 고를 수 있습니다. 나머지 두 묶음은 기한 안에 답하거나 결과를 알아야 하는 알림입니다.${ASM}`),
      batchSec(),
      alwaysSec(),
    ].join("");
  }

  // ── 그리기 ──
  const app = document.getElementById("app");
  const views = { a: viewA, b: viewB, c: viewC };
  function render() {
    const dirty = JSON.stringify(state) !== saved;
    const bar = dirty
      ? `<div class="bar"><button class="btn btn--text btn--sm" type="button" data-act="undo">되돌리기</button><button class="btn" type="button" data-act="save">저장</button></div>`
      : savedNote ? `<p class="saved" role="status">저장되었습니다.</p>` : "";
    document.getElementById("nsBody").innerHTML = (views[v] || viewA)() + bar;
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

  const link = (o) => { const p = new URLSearchParams({ v, role, ...(startOff ? { off: "1" } : {}), ...o }); [...p].forEach(([k, val]) => val === "" && p.delete(k)); return "?" + p; };
  const tool = `<nav class="tool" aria-label="시안 전환(시안 도구)">
      <span class="grp"><span>시안</span>${["a", "b", "c"].map((x) => `<a href="${link({ v: x })}" aria-current="${v === x}">${x.toUpperCase()}</a>`).join("")}</span>
      <span class="grp"><span>보는 사람</span><a href="${link({ role: "fan" })}" aria-current="${role === "fan"}">팬</a><a href="${link({ role: "creator" })}" aria-current="${role === "creator"}">크리에이터</a></span>
      <span class="grp"><span>상태</span><a href="${link({ off: "" })}" aria-current="${!startOff}">기본</a><a href="${link({ off: "1" })}" aria-current="${startOff}">${v === "b" ? "전부 끔" : "받지 않기"}</a></span>
      <a class="cmp" href="compare.html?role=${role}${startOff ? "&off=1" : ""}">세 시안 나란히</a></nav>`;

  app.innerHTML = shell + `<main class="ns"><div class="nsCol"><header class="nsHead"><h1>알림 설정</h1></header><div class="nsBody" id="nsBody"></div></div></main>` + tool;
  render();

  // ── 조작 ──
  app.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sw],[data-act]");
    if (!b) return;
    if (b.dataset.act === "undo") { Object.assign(state, JSON.parse(saved)); savedNote = false; }
    else if (b.dataset.act === "save") { saved = JSON.stringify(state); savedNote = true; }
    else if (b.dataset.sw === "batch") state.batch = !state.batch;
    else if (b.dataset.sw === "all") { const on = !byCat("progress").every((i) => state.sw[i.id]); byCat("progress").forEach((i) => (state.sw[i.id] = on)); }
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
    else return;
    savedNote = false;
    render();
    const again = document.querySelector(`input[name="${t.name}"][value="${t.value}"]`);
    if (again) again.focus();
  });
  window.__initial = initial;
})();
