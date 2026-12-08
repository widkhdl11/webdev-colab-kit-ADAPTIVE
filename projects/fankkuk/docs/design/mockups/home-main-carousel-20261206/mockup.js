/* 메인 재구성 시안(2026-12-06) — 화면 동작만. 데이터는 아래 목록(실제 구현에서는 코드 안 데이터 목록·DB 읽기). */
(function () {
  "use strict";
  const q = new URLSearchParams(location.search);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const num = (name, def) => (q.has(name) && /^\d+$/.test(q.get(name)) ? Number(q.get(name)) : def);

  // ── 시안 상태(주소 뒤 ?role=guest|fan|creator&early=12&follow=1&todo=1&slides=7&float=4&hero=0|1|2|3&arrow=1|2&ep=0|1&el=0|1 · 제목 강조 hero=a|b|c 또는 ht=a|b|c) ──
  const S = {
    role: ["guest", "fan", "creator"].includes(q.get("role")) ? q.get("role") : "guest",
    early: Math.min(50, num("early", 12)),
    follow: num("follow", 1) > 0,
    todo: num("todo", 1) > 0,
    slides: Math.max(0, Math.min(7, num("slides", 7))),
    float: Math.max(0, Math.min(4, num("float", 4))),
    hero: /^\d+$/.test(q.get("hero") || "") ? Math.min(3, num("hero", 1)) : 1, // 2026-12-07 첫 화면 비교안: 0 지금 · 1 검색 칸 걸침 · 2 둥근 판 · 3 한 줄기
    arrow: num("arrow", 1) === 2 ? 2 : 1, // 배너 화살표: 1 짙은 원 · 2 흰 원
    // 2026-12-07 댓글 「"주소 공개 없이 전하는 선물" 강조 스타일을 바꿔줘 … ?hero=a|b|c 로 바꿔 볼 수 있게」 — 구역 제목 강조 시안: a 서체 섞기(기본) · b 굵기 대비 · c 색만.
    // 첫 화면 비교안도 hero(숫자 0~3)를 쓰고 있어서, 글자(a|b|c)면 제목 강조, 숫자면 첫 화면으로 읽는다. 둘을 함께 고를 때는 제목 강조를 ht=a|b|c 로
    ht: ["a", "b", "c"].includes(q.get("hero")) ? q.get("hero") : ["a", "b", "c"].includes(q.get("ht")) ? q.get("ht") : "a",
    hc: Math.max(0, Math.min(3, num("hc", 1))), // 2026-12-08 댓글 「검색바를 밖으로 빼면 이 섹션 내용을 고쳐야 할 것 같다」 — 첫 화면 문구: 0 지금 · 1 가치 문장을 제목으로(기본) · 2 응원 · 3 짧은 행동
    hr: Math.max(0, Math.min(2, num("hr", 1))), // 2026-12-08 댓글 「그림도 바꾸고 그냥 재디자인해줘」 — 첫 화면 재디자인: 0 지금 · 1 택배 보낼 곳 예시(기본) · 2 팬꾹으로 오는 상자 그림
    hbg: Math.max(0, Math.min(3, num("hbg", 0))), // 2026-12-07 댓글 「이 섹션 배경 색감이나 디자인이 구린 것 같은데」 — 첫 화면 띠 배경: 0 지금 · 1 흰 바탕·원 하나 · 2 남색 띠 · 3 하늘 메시
    el: num("el", 1) === 0 ? 0 : 1, // 2026-12-07 댓글 「슬라이드 말고 펼치기로」 — 초기 판 카드 줄: 1 펼치기(기본) · 0 옆으로 넘기기(전)
    ep: num("ep", 1) === 0 ? 0 : 1, // 2026-12-07 초기 판: 사용자 「안 A로」 → 1 안 A(마스코트 + 얼굴 묶음)가 기본. 0(전 모양)은 비교용으로 주소에만
  };
  document.documentElement.dataset.ep = String(S.ep);
  document.documentElement.dataset.ht = S.ht;
  if (S.hbg) document.documentElement.dataset.hbg = String(S.hbg);
  document.documentElement.dataset.el = String(S.el);
  document.documentElement.dataset.hr = String(S.hr);
  document.documentElement.dataset.herov = String(S.hero);
  document.documentElement.dataset.arrow = String(S.arrow);
  const member = S.role !== "guest";
  document.documentElement.dataset.role = S.role;

  /* 첫 화면 문구 — 제목 「선물을 보낼 크리에이터 찾기」는 바로 아래 검색 칸을 가리키는 이름이었다. 검색 칸이 첫 화면 위로 나가서
     제목이 가리킬 행동이 없어졌다 → 제목이 서비스가 해 주는 일을 말하게 바꾼다. 가치 두 줄과 같은 말이 겹치지 않게 같이 고친다.
     사실 근거: 「결제 후 상자별 팬꾹 주소가 발급됩니다」(4단계 띠 01), 「승인한 선물만 팬꾹이 검수해 전달해요」(지금 가치 문장).
     2026-12-08 첫 줄을 「결제하면 상자마다 팬꾹 주소가 나와요」에서 바꿨다 — 승인 전 주문은 팬이 「먼저 보내기」를 눌러야 주소가 보인다
     (approval-signature INV-S9). 결제만으로 주소가 보인다고 읽히지 않게, 언제 보이는지 대신 어디로 보내는지를 쓴다 */
  const HERO_COPY = {
    1: { eyebrow: "크리에이터에게 선물을 보낼 때", title: "주소를 몰라도<br> 선물을 보낼 수 있어요",
         value: ["상자는 크리에이터 주소 대신 <strong>팬꾹 주소</strong>로 보내요.", "<strong>승인한 선물만</strong> 팬꾹이 검수해 전달해요."] },
    2: { eyebrow: "크리에이터에게 선물을 보낼 때", title: "좋아하는 크리에이터에게<br> 선물로 응원을",
         value: null },
    3: { eyebrow: null, title: "크리에이터에게<br> 선물 보내기", value: null },
  }[S.hc];
  if (HERO_COPY) {
    const hero = document.querySelector("[data-hero]");
    const eb = hero.querySelector("[class*=__eyebrow]");
    if (HERO_COPY.eyebrow === null) eb.remove(); else eb.textContent = HERO_COPY.eyebrow;
    hero.querySelector("#hero-title").innerHTML = HERO_COPY.title;
    if (HERO_COPY.value) hero.querySelector("[class*=__value]").innerHTML = HERO_COPY.value.map((t) => `<span>${t}</span>`).join("");
  }

  /* 첫 화면 재디자인(hr) — 고양이 돋보기 그림은 「크리에이터 찾기」 제목에 맞춘 그림이라, 제목이 「주소를 몰라도 선물을 보낼 수 있어요」로
     바뀌면 그림이 말하는 것과 제목이 다르다(design-prompt 5-6). 1: 제목이 말하는 방식(크리에이터 주소 대신 팬꾹 주소 + 상자별 6자리)을
     택배 보낼 곳 예시로 보여 준다(5-1·5-5 「화면 예시」 표시). 2: 기존 그림 「팬꾹으로 오는 상자」(about/company-arrival)로 바꾼다.
     6자리 7KMX3A 는 예시 — 쓰는 글자 20자 안에서 골랐다(inbound-address-code INV-C1). 사무실 주소 자체는 적지 않는다 */
  if (S.hr) {
    const heroIn = document.querySelector("[data-hero] [class*=__heroIn]");
    const oldArt = heroIn && heroIn.querySelector("[class*=__heroArt]");
    if (oldArt) {
      const fig = document.createElement("div");
      fig.dataset.when = "guest";
      fig.setAttribute("aria-hidden", "true");
      if (S.hr === 1) {
        fig.className = "mk-ship";
        fig.innerHTML = `
          <div class="mk-ship__card">
            <p class="mk-ship__head"><span class="mk-ship__title">택배 보낼 곳</span><span class="mk-ship__ex">화면 예시</span></p>
            <div class="mk-ship__row mk-ship__row--off">
              <span class="mk-ship__key">크리에이터 주소</span>
              <span class="mk-ship__val"><span class="mk-ship__blur"></span><span class="mk-ship__lock">팬에게 비공개</span></span>
            </div>
            <div class="mk-ship__row mk-ship__row--on">
              <span class="mk-ship__key">팬꾹 주소</span>
              <span class="mk-ship__val"><span>팬꾹 사무실 주소</span><span class="mk-ship__code">7KMX3A</span></span>
              <span class="mk-ship__note">끝 6자리는 상자마다 달라요</span>
            </div>
          </div>
          <img class="mk-ship__cat" src="/public/images/mascot-gift.png" width="1024" height="1024" alt="">`;
      } else {
        fig.className = "mk-arrive";
        fig.innerHTML = `<img src="/public/images/about/company-arrival.png" width="1448" height="1086" alt="">`;
      }
      oldArt.replaceWith(fig);
    }
  }

  /* 상태 줄 링크 — 지금 고른 값 표시 */
  document.querySelectorAll(".mk-states a[data-k]").forEach((a) => {
    const k = a.dataset.k, v = a.dataset.v;
    const next = new URLSearchParams(location.search);
    next.set(k, v);
    a.href = "?" + next.toString();
    if (String(S[k] === true ? 1 : S[k] === false ? 0 : S[k]) === v) a.setAttribute("aria-current", "true");
  });

  /* ── 로그인 후 세 군데 + 상단 바 ── */
  document.querySelectorAll("[data-when]").forEach((el) => {
    const w = el.dataset.when; // guest | member | fan | creator | not-creator
    const show = w === S.role || (w === "member" && member) || (w === "not-creator" && S.role !== "creator");
    el.hidden = !show;
  });
  const hero = document.querySelector("[data-hero]");
  if (hero) hero.classList.toggle("mk-hero-member", member);
  const todo = document.querySelector("[data-todo]");
  if (todo) todo.hidden = !S.todo;

  /* ── A. 배너 넘김 칸(Embla, loop) ── */
  const banner = document.querySelector(".mk-banner");
  if (banner) {
    const slides = [...banner.querySelectorAll(".mk-banner__slide")];
    slides.forEach((s, i) => { if (i >= S.slides) s.remove(); });
    const live = [...banner.querySelectorAll(".mk-banner__slide")];
    if (live.length === 0) banner.remove();
    else if (live.length === 1) {
      banner.classList.add("is-single");
      live[0].classList.add("is-active");
    } else {
      const viewport = banner.querySelector(".mk-banner__viewport");
      const embla = window.EmblaCarousel(viewport, { loop: true, align: "center", containScroll: false, duration: 28 });
      const dotsBox = banner.querySelector(".mk-dots");
      const dots = live.map((s, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("aria-label", `${i + 1}번째 배너 보기`);
        b.addEventListener("click", () => embla.scrollTo(i, reduced));
        dotsBox.append(b);
        return b;
      });
      const sync = () => {
        const cur = embla.selectedScrollSnap();
        live.forEach((s, i) => {
          const on = i === cur;
          s.classList.toggle("is-active", on);
          s.setAttribute("aria-label", `${i + 1} / ${live.length}`);
          s.querySelectorAll("a").forEach((a) => (on ? a.removeAttribute("tabindex") : a.setAttribute("tabindex", "-1")));
          s.toggleAttribute("aria-hidden", !on);
        });
        dots.forEach((d, i) => (i === cur ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current")));
      };
      embla.on("select", sync);
      embla.on("reInit", sync);
      sync();
      banner.querySelector(".mk-bigarrow--prev").addEventListener("click", () => embla.scrollPrev(reduced));
      banner.querySelector(".mk-bigarrow--next").addEventListener("click", () => embla.scrollNext(reduced));
      // 엿보는 장을 누르면 그 장이 가운데로(링크로 가지 않는다)
      live.forEach((s, i) => s.addEventListener("click", (e) => {
        if (s.classList.contains("is-active")) return;
        if (!embla.clickAllowed()) return;
        e.preventDefault();
        embla.scrollTo(i, reduced);
      }, true));
    }
  }

  /* ── 가로 줄 공통: 끝에 닿은 쪽 화살표 숨김, 다 들어가면 둘 다 숨김 ── */
  function wireRow(wrap) {
    const row = wrap.querySelector("ul");
    const prev = wrap.querySelector(".mk-chev--prev");
    const next = wrap.querySelector(".mk-chev--next");
    const measure = () => {
      const canPrev = row.scrollLeft > 1;
      const canNext = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
      // 끝에 닿아 숨는 화살표에 초점이 있었으면 반대쪽으로 옮긴다
      if (!canNext && document.activeElement === next && canPrev) prev.hidden = false, prev.focus();
      if (!canPrev && document.activeElement === prev && canNext) next.hidden = false, next.focus();
      prev.hidden = !canPrev;
      next.hidden = !canNext;
      row.toggleAttribute("data-more-right", canNext);
    };
    const step = (dir) => {
      const li = row.querySelector("li");
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const unit = li ? li.getBoundingClientRect().width + gap : row.clientWidth;
      const k = Math.max(1, Math.floor((row.clientWidth - 64) / unit));
      row.scrollBy({ left: dir * unit * k, behavior: reduced ? "auto" : "smooth" });
    };
    prev.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    row.addEventListener("scroll", measure, { passive: true });
    new ResizeObserver(measure).observe(row);
    wrap._measure = measure;
    measure();
  }

  /* ── B. 크리에이터 줄 — 로그인 전: 초기 크리에이터 판이 보이고 50명 미만이면 숨김 / 로그인 후: 늘 보임, 팔로우·신규 탭 ── */
  const creators = document.querySelector("[data-creators]");
  const earlyShown = true; // 시안: 오픈 이벤트 기간
  if (creators) {
    // 2026-12-07 댓글 「신규 크리에이터 섹션은 로그인 전 화면에서도 나와야 한다」 — 지시문 B절의 「초기 판이 50명 미만이면 로그인 전에는 숨김」 규칙을 뺐다
    const tabs = creators.querySelector(".mk-tabs");
    const title = creators.querySelector("h2");
    const panels = { follow: creators.querySelector("[data-list=follow]"), newest: creators.querySelector("[data-list=newest]") };
    const show = (key) => {
      Object.entries(panels).forEach(([k, el]) => (el.hidden = k !== key));
      tabs.querySelectorAll("[role=tab]").forEach((t) => {
        const on = t.dataset.tab === key;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
      });
      creators.querySelectorAll(".mk-rowwrap").forEach((w) => w._measure && w._measure());
    };
    if (member && S.follow) {
      title.textContent = "크리에이터";
      tabs.hidden = false;
      tabs.querySelectorAll("[role=tab]").forEach((t) => {
        t.addEventListener("click", () => show(t.dataset.tab));
        t.addEventListener("keydown", (e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          const other = [...tabs.querySelectorAll("[role=tab]")].find((x) => x !== t);
          other.focus();
          show(other.dataset.tab);
        });
      });
      show("follow");
    } else {
      title.textContent = "신규 크리에이터";
      tabs.hidden = true;
      panels.follow.remove();
      panels.newest.hidden = false;
    }
  }

  /* ── B-2. 초기 크리에이터 판 — 큰 숫자 + 50칸 자리표(채워진 자리만 색) ── */
  const early = document.querySelector("[data-early]");
  if (early) {
    const n = S.early;
    early.querySelector("[data-count]").textContent = String(n);
    const bar = early.querySelector("[data-bar]");
    if (n >= 50) {
      // 마감: 자리표·남은 자리·가입 버튼 없음(상태표 early-full)
      bar.remove();
      early.querySelectorAll("[data-early-open]").forEach((el) => el.remove());
    } else {
      bar.setAttribute("aria-valuenow", String(n));
      bar.setAttribute("aria-valuetext", `50명 중 ${n}명 참여`);
      bar.innerHTML = Array.from({ length: 50 }, (_, k) => `<i${k < n ? ' class="on"' : ""}></i>`).join("");
      early.querySelector("[data-left2]").textContent = String(50 - n);
    }
    const cards = [...early.querySelectorAll("li[data-card]")];
    cards.forEach((li, k) => { if (k >= n) li.remove(); });
    const empty = early.querySelector("li[data-empty]");
    if (n >= 50) empty.remove();
    else empty.querySelector("[data-left]").textContent = String(50 - n);
    // 안 A: 자리표 대신 이미 들어온 크리에이터의 얼굴을 겹쳐 보여 준다(앞 6명 + 「+n명」). 얼굴 둘레는 카드의 개인 색
    if (S.ep === 1 && n > 0) {
      const faces = document.createElement("div");
      faces.className = "mk-early__faces";
      faces.setAttribute("aria-hidden", "true"); // 같은 정보(참여 인원)는 숫자와 카드 줄이 이미 읽어 준다
      const shown = cards.slice(0, Math.min(n, 6));
      faces.innerHTML = shown.map((li) => {
        const head = li.querySelector("[data-card-head]");
        const ring = head ? head.style.getPropertyValue("--personal") : "";
        const src = li.querySelector("img.face").getAttribute("src");
        return `<span style="--ring:${ring || "var(--white)"}"><img src="${src}" alt=""></span>`;
      }).join("") + (n > shown.length ? `<b>+${n - shown.length}</b>` : "");
      early.querySelector(".mk-early__num").before(faces);
    }
  }

  /* 초기 판 펼치기(2026-12-07 댓글 「슬라이드 말고 펼치기로. 아래에 카드 윗부분만 살짝 보이게, 펼치기를 누르면 구역이 길어지고 안에서 스크롤, 접기도」)
     · 접힘: 카드 첫 줄 + 둘째 줄 윗부분 56px만 보이고 아래로 흐려진다. 가려진 카드는 inert(탭으로 못 들어감)
     · 펼침: 구역이 약 두 줄 반(화면 높이 80% 이하)까지 길어지고 그 안에서 세로로 스크롤한다
     · 카드가 한 줄에 다 들어가면 단추·흐림 없음 */
  const foldWrap = document.querySelector(".mk-early__rowwrap");
  if (S.el === 1 && foldWrap) {
    const row = foldWrap.querySelector("ul");
    row.id = "early-row";
    foldWrap.removeAttribute("aria-roledescription"); // 이제 넘기는 줄이 아니다
    foldWrap.removeAttribute("aria-label");
    foldWrap.querySelectorAll(".mk-chev").forEach((b) => b.remove());
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn--line mk-fold";
    btn.setAttribute("aria-controls", "early-row");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = '<span data-fold-label>펼치기</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>';
    foldWrap.after(btn);
    const PEEK = 56;
    let open = false, h = { shut: 0, open: 0, second: 0, fits: true };
    const measure = () => {
      const lis = [...row.children];
      if (!lis.length) return;
      const top = lis[0].offsetTop;
      const second = lis.find((li) => li.offsetTop > top + 2);
      h.fits = !second;
      if (second) {
        h.second = second.offsetTop;
        h.shut = second.offsetTop + PEEK;
        const rowH = second.offsetTop - top;
        h.open = Math.min(top + rowH * 2.4, Math.round(window.innerHeight * 0.8)); // 셋째 줄 윗부분이 보여 안에서 더 내릴 수 있다는 게 보이게
        h.open = Math.max(h.open, h.shut + 120);
      }
    };
    const apply = () => {
      measure();
      foldWrap.toggleAttribute("data-fits", h.fits);
      btn.hidden = h.fits;
      if (h.fits) { row.style.maxHeight = ""; [...row.children].forEach((li) => (li.inert = false)); return; }
      row.style.maxHeight = (open ? h.open : h.shut) + "px";
      foldWrap.classList.toggle("is-open", open);
      [...row.children].forEach((li) => (li.inert = !open && li.offsetTop >= h.second));
      btn.setAttribute("aria-expanded", String(open));
      btn.querySelector("[data-fold-label]").textContent = open ? "접기" : "펼치기";
    };
    btn.addEventListener("click", () => {
      open = !open;
      if (!open) row.scrollTo({ top: 0, behavior: "auto" });
      apply();
      if (!open) { // 접은 뒤 단추가 화면 위로 사라졌으면 구역 머리로 돌아온다
        const r = btn.getBoundingClientRect();
        if (r.top < 0) document.querySelector("[data-early]").scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
      }
    });
    const onEnd = () => foldWrap.classList.toggle("is-end", row.scrollTop + row.clientHeight >= row.scrollHeight - 2);
    row.addEventListener("scroll", onEnd, { passive: true });
    new ResizeObserver(() => { apply(); onEnd(); }).observe(row);
    apply();
  }

  document.querySelectorAll(S.el === 1 ? ".mk-rowwrap" : ".mk-rowwrap, .mk-early__rowwrap").forEach(wireRow);

  /* ── E3. 링크 복사 ── */
  const copyBtn = document.querySelector("[data-copy]");
  if (copyBtn) copyBtn.addEventListener("click", () => {
    const msg = document.querySelector("[data-copy-msg]");
    const text = "https://" + copyBtn.dataset.copy;
    const done = () => (msg.textContent = "링크를 복사했습니다.");
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => (msg.textContent = "복사하지 못했습니다. 링크를 길게 눌러 복사해 주세요."));
    else done();
  });

  /* ── D. 옆에 떠 있는 세로 배너 ── */
  // 2026-12-07 사용자 「임시 배너 이미지 넣어줘」 — 받은 세로 배너 4장(크리에이터 홍보 광고 예시, 916×1717 → 458 폭 webp)
  const FLOAT = [
    { img: "banners/side-01-raon.webp", title: "광고. 라온, 오늘부터 같이 놀아요. 첫 방송. 라온 만나러 가기", href: "/raon" },
    { img: "banners/side-02-momo.webp", title: "광고. 오늘은 모모 생일! 함께 축하해요. 생일 방송 보러 가기", href: "/momo" },
    { img: "banners/side-03-iseo.webp", title: "광고. 잠들기 전, 한 곡 어때요? 이서 노래 방송. 노래 들으러 가기", href: "/iseo" },
    { img: "banners/side-04-duri.webp", title: "광고. 두리, 오늘도 같이 한 판! 게임 방송 보러 가기", href: "/duri" },
  ].slice(0, S.float);
  const KEY = "fankkuk:float-banner-min";
  const WIDE = window.matchMedia("(min-width: 1400px)"); // 1400 미만이면 넓어진 크리에이터 줄 끝(옆 카드)과 겹친다(1381 실측 2px)
  let floatEl = null, timer = null, idx = 0, paused = reduced, hover = false;

  function mountFloat() {
    if (floatEl || FLOAT.length === 0 || !WIDE.matches) return;
    floatEl = document.createElement("aside");
    floatEl.className = "mk-float" + (FLOAT.length === 1 ? " is-single" : "");
    floatEl.setAttribute("aria-roledescription", "캐러셀");
    floatEl.setAttribute("aria-label", "알림 배너");
    floatEl.dataset.shown = "false";
    floatEl.innerHTML =
      FLOAT.map((b, i) => `<a class="mk-float__slide" href="${b.href}" aria-label="${b.title}"${i ? " hidden" : ""}><img src="${b.img}" alt=""></a>`).join("") +
      `<button type="button" class="mk-float__min" aria-label="배너 접기" aria-expanded="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>` +
      `<button type="button" class="mk-float__open" aria-label="배너 펼치기" aria-expanded="false"><img src="/public/images/home/icon-gift.webp" alt=""></button>` +
      `<div class="mk-float__pill">` +
      `<button type="button" data-f="prev" aria-label="이전 배너"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>` +
      `<span class="mk-float__count" aria-live="polite"></span>` +
      `<button type="button" data-f="next" aria-label="다음 배너"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>` +
      `<span class="mk-float__div" aria-hidden="true"></span>` +
      `<button type="button" data-f="toggle"></button></div>`;
    document.body.append(floatEl);
    // 2026-12-07 댓글 「x 대신 최소화 버튼으로」 — 닫아서 없애지 않고 작은 선물 버튼으로 접는다. 접힌 상태는 탭을 닫을 때까지 기억한다
    floatEl.querySelector(".mk-float__min").addEventListener("click", () => setMin(true));
    floatEl.querySelector(".mk-float__open").addEventListener("click", () => setMin(false));
    if (sessionStorage.getItem(KEY)) floatEl.classList.add("is-min");
    floatEl.querySelector("[data-f=prev]").addEventListener("click", () => go(idx - 1));
    floatEl.querySelector("[data-f=next]").addEventListener("click", () => go(idx + 1));
    floatEl.querySelector("[data-f=toggle]").addEventListener("click", () => { paused = !paused; paint(); });
    floatEl.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; paint(); } });
    floatEl.addEventListener("pointerleave", () => { hover = false; paint(); });
    floatEl.addEventListener("focusin", () => { hover = true; paint(); });
    floatEl.addEventListener("focusout", () => { hover = false; paint(); });
    paint();
    reveal();
  }
  function setMin(on) {
    if (!floatEl) return;
    floatEl.classList.toggle("is-min", on);
    if (on) sessionStorage.setItem(KEY, "1"); else sessionStorage.removeItem(KEY);
    paint();
    floatEl.querySelector(on ? ".mk-float__open" : ".mk-float__min").focus();
    reveal();
  }
  function unmountFloat() { clearInterval(timer); timer = null; floatEl && floatEl.remove(); floatEl = null; }
  function go(i) { idx = (i + FLOAT.length) % FLOAT.length; paint(); }
  function paint() {
    if (!floatEl) return;
    floatEl.querySelectorAll(".mk-float__slide").forEach((a, i) => (a.hidden = i !== idx));
    const c = floatEl.querySelector(".mk-float__count");
    c.textContent = `${idx + 1}/${FLOAT.length}`;
    const t = floatEl.querySelector("[data-f=toggle]");
    t.setAttribute("aria-label", paused ? "자동 넘김 켜기" : "자동 넘김 멈추기");
    t.innerHTML = paused
      ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l11-7z"/></svg>`
      : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>`;
    c.setAttribute("aria-live", paused || hover ? "polite" : "off");
    clearInterval(timer);
    timer = null;
    if (!paused && !hover && FLOAT.length > 1 && !floatEl.classList.contains("is-min")) timer = setInterval(() => go(idx + 1), 3500);
  }
  // 2026-12-07 댓글: 처음부터 보이고, 배너 위 끝이 화면 위에서 30% 자리에 있다.
  // 2차 댓글 「부드럽게 따라다니도록」: 1차 때는 문서에 붙어 있다가 스크롤이 멈추면 따라왔다 — 그래서 빨리 내리면 화면 밖으로
  // 밀려났다가 돌아왔다(1200px 한 번에 내리면 위로 600px 넘게 나갔다 들어옴, 실측). 이제는 화면에 고정해 두고,
  // 스크롤한 거리의 35%만큼(최대 40px) 페이지 쪽으로 끌려갔다가 제자리로 돌아온다. 돌아오는 거리는 TAU(0.32초)마다 1/e 로 준다.
  // 위치는 transform 으로만 바꾼다(소수점 이동, 배치 재계산 없음). 하단이 올라오면 하단 위 24px 에서 같이 밀려 올라간다.
  // 움직임 줄이기: 끌림 없이 고정, 하단 밀림만
  const TAU = 320, PULL = 0.35, MAXLAG = 40;
  let lag = 0, lastScroll = scrollY, raf = 0, last = 0;
  function footPush() {
    const foot = document.querySelector("footer, .site-footer");
    if (!foot || !floatEl) return 0;
    const bottom = innerHeight * 0.3 + floatEl.offsetHeight;
    return Math.min(0, foot.getBoundingClientRect().top - 24 - bottom);
  }
  function step(now) {
    raf = 0;
    if (!floatEl) return;
    const dt = last ? Math.min(now - last, 64) : 16;
    last = now;
    lag *= Math.exp(-dt / TAU);
    if (Math.abs(lag) < 0.2) lag = 0;
    floatEl.style.transform = `translate3d(0, ${(footPush() + lag).toFixed(2)}px, 0)`;
    if (lag !== 0) raf = requestAnimationFrame(step); else last = 0;
  }
  function onScroll() {
    const d = scrollY - lastScroll;
    lastScroll = scrollY;
    if (!reduced) lag = Math.max(-MAXLAG, Math.min(MAXLAG, lag - d * PULL));
    reveal();
  }
  function reveal() {
    if (!floatEl) return;
    floatEl.dataset.shown = "true";
    if (!raf) raf = requestAnimationFrame(step);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", reveal);
  WIDE.addEventListener("change", () => (WIDE.matches ? mountFloat() : unmountFloat()));
  mountFloat();
})();

/* 2026-12-07 검색 칸: 넘어가는 예시 글 + 「/」 단축키 */
(() => {
  const form = document.querySelector(".mk-search");
  if (!form) return;
  const input = form.querySelector("input");
  const roll = form.querySelector(".mk-search__roll");
  const n = roll ? roll.children.length : 0;
  if (input && roll) {
    input.placeholder = " "; // 예시 글이 대신 보인다. 화면 낭독기는 label 「크리에이터 검색」을 읽는다
    form.classList.add("is-rolling");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let i = 0;
    if (!still && n > 1) {
      roll.append(roll.children[0].cloneNode(true));
      setInterval(() => {
        if (document.activeElement === input && input.value) return;
        i += 1;
        roll.style.transform = `translateY(${-1.5 * i}em)`;
        if (i === n) { // 맨 끝의 첫 글 복사본까지 올라간 뒤, 움직임 없이 맨 위로 되돌린다 — 늘 위로만 넘어가 보이게
          setTimeout(() => { roll.style.transition = "none"; roll.style.transform = "translateY(0)"; i = 0; void roll.offsetHeight; roll.style.transition = ""; }, 500);
        }
      }, 2800);
    }
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    input?.focus();
  });
})();
