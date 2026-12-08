"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { bannerLinkKind } from "@/entities/banner/model/banner";
import { BannerPicture } from "@/entities/banner/ui/banner-picture";
import type { MainBannerSlide } from "../model/main-banners";
import f from "./side-float-banner.module.css";

// 옆에 떠 있는 세로 배너(명세 docs/ux/pages/home.md 요소 9 · 시안 home-main-carousel-20261206 mockup.css 「D」와 mockup.js 옆 배너).
// - 폭 1400 이상에서만 그린다. 그보다 좁으면 넓어진 크리에이터 줄 끝과 겹친다(시안 1381 실측 2px). 장이 0개여도 그리지 않는다(`float-hidden`)
// - 화면 위 30% 자리에 고정. 스크롤하면 스크롤 거리의 35%(최대 40px)만큼 페이지 쪽으로 끌렸다가 0.32초마다 1/e 로 제자리에 돌아온다.
//   하단이 올라오면 하단 위 24px 에서 같이 밀려 올라간다. 자리는 transform 으로만 바꾼다(배치 재계산 없음). 움직임 줄이기면 끌림 없이 하단 밀림만
// - 3.5초마다 다음 장(10-4 멈출 수 있게: 멈춤 단추, 마우스를 올리거나 초점이 들어오면 멈춤, 접힌 동안 멈춤). 움직임 줄이기면 멈춘 채로 시작
// - 접기 「−」: 52px 둥근 선물 단추로 접힌다. 누르면 다시 펼쳐진다. 접힌 상태는 탭을 닫을 때까지 기억한다(sessionStorage)
// - 장은 운영자가 「옆 세로 배너」 자리로 올린 그림(docs/specs/banners.md INV-Y11). 「광고」 꼬리표는 배너 그림 부품이 그림 왼쪽 위에(INV-Y7),
//   링크 갈래는 여기서 다시 가른다(INV-Y3 — 팬꾹 안 같은 탭, https 바깥 새 탭 + noopener noreferrer, 규칙 밖이면 그림만)
// 서버 그림에는 넣지 않는다 — 화면 폭과 접힘 기억은 브라우저에서만 알 수 있어, 처음 그린 뒤에 나타난다.

const WIDE_QUERY = "(min-width: 1400px)";
const MIN_KEY = "fankkuk:float-banner-min";
const AUTO_MS = 3500;
const TAU_MS = 320;
const PULL = 0.35;
const MAX_LAG_PX = 40;
/** 하단 위로 띄우는 거리 — --space-6 */
const FOOT_GAP_PX = 24;

const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function readMin() {
  try {
    return window.sessionStorage.getItem(MIN_KEY) === "1";
  } catch {
    return false; // 저장소를 막은 브라우저 — 펼친 채로
  }
}
function writeMin(on: boolean) {
  try {
    if (on) window.sessionStorage.setItem(MIN_KEY, "1");
    else window.sessionStorage.removeItem(MIN_KEY);
  } catch {
    // 기억하지 못해도 이번 화면에서는 접힌다
  }
}

function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

function SideSlide({ slide, hidden }: { slide: MainBannerSlide; hidden: boolean }) {
  const picture = <BannerPicture imgClassName={f.img} src={slide.src} width={slide.width} height={slide.height} alt={slide.alt} isAd={slide.isAd === true} small />;
  const kind = slide.href ? bannerLinkKind(slide.href) : null;
  if (!slide.href || kind === null) {
    return (
      <div className={f.slide} hidden={hidden}>
        {picture}
      </div>
    );
  }
  if (kind === "external") {
    return (
      <a className={f.slide} href={slide.href} target="_blank" rel="noopener noreferrer" hidden={hidden}>
        {picture}
        <span className="sr-only">(새 탭에서 열림)</span>
      </a>
    );
  }
  return (
    <Link className={f.slide} href={slide.href} hidden={hidden}>
      {picture}
    </Link>
  );
}

function FloatBanner({ slides }: { slides: readonly MainBannerSlide[] }) {
  const n = slides.length;
  const root = useRef<HTMLElement>(null);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(reducedMotion);
  const [hover, setHover] = useState(false);
  const [min, setMin] = useState(readMin);
  const focusAfterToggle = useRef(false);

  // 자동 넘김 — 장을 옮길 때마다 3.5초를 다시 센다
  useEffect(() => {
    if (paused || hover || min || n < 2) return;
    const t = setTimeout(() => setIdx((i) => (i + 1) % n), AUTO_MS);
    return () => clearTimeout(t);
  }, [paused, hover, min, n, idx]);

  // 접기·펼치기 뒤 초점을 반대쪽 단추로 — 누른 단추가 사라져 초점이 문서 맨 앞으로 튀지 않게
  useEffect(() => {
    if (!focusAfterToggle.current) return;
    focusAfterToggle.current = false;
    root.current?.querySelector<HTMLButtonElement>("[data-float-toggle]")?.focus();
  }, [min]);

  // 스크롤 끌림 + 하단 밀림
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const still = reducedMotion();
    let lag = 0;
    let last = 0;
    let raf = 0;
    let lastY = window.scrollY;
    const footPush = () => {
      const foot = document.querySelector(".site-footer");
      if (!foot) return 0;
      const bottom = window.innerHeight * 0.3 + el.offsetHeight;
      return Math.min(0, foot.getBoundingClientRect().top - FOOT_GAP_PX - bottom);
    };
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(now - last, 64) : 16;
      last = now;
      lag *= Math.exp(-dt / TAU_MS);
      if (Math.abs(lag) < 0.2) lag = 0;
      el.style.transform = `translate3d(0, ${(footPush() + lag).toFixed(2)}px, 0)`;
      if (lag !== 0) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onScroll = () => {
      const y = window.scrollY;
      const d = y - lastY;
      lastY = y;
      if (!still) lag = Math.max(-MAX_LAG_PX, Math.min(MAX_LAG_PX, lag - d * PULL));
      kick();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", kick);
    kick();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", kick);
    };
  }, [min]);

  const toggleMin = (on: boolean) => {
    writeMin(on);
    focusAfterToggle.current = true;
    setMin(on);
  };
  const go = (i: number) => setIdx(((i % n) + n) % n);

  return (
    <aside
      ref={root}
      className={f.root}
      data-min={min ? "" : undefined}
      aria-roledescription="캐러셀"
      aria-label="알림 배너"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHover(true);
      }}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHover(false);
      }}
    >
      {min ? (
        <button type="button" className={f.open} aria-label="배너 펼치기" aria-expanded="false" data-float-toggle="" onClick={() => toggleMin(false)}>
          <img src="/images/home/icon-gift.webp" width={30} height={30} alt="" />
        </button>
      ) : (
        <>
          <button type="button" className={f.min} aria-label="배너 접기" aria-expanded="true" data-float-toggle="" onClick={() => toggleMin(true)}>
            <Glyph d="M6 12h12" />
          </button>
          <div className={f.frame}>
            {slides.map((slide, i) => (
              <SideSlide key={slide.id} slide={slide} hidden={i !== idx} />
            ))}
          </div>
          {n > 1 ? (
            <div className={f.pill}>
              <button type="button" aria-label="이전 배너" onClick={() => go(idx - 1)}>
                <Glyph d="m15 18-6-6 6-6" />
              </button>
              <span className={f.count} aria-live={paused || hover ? "polite" : "off"}>
                {idx + 1}/{n}
              </span>
              <button type="button" aria-label="다음 배너" onClick={() => go(idx + 1)}>
                <Glyph d="m9 18 6-6-6-6" />
              </button>
              <span className={f.div} aria-hidden="true" />
              <button type="button" aria-label={paused ? "자동 넘김 켜기" : "자동 넘김 멈추기"} onClick={() => setPaused((p) => !p)}>
                {paused ? <Glyph d="M7 5v14l11-7z" /> : <Glyph d="M8 5v14M16 5v14" />}
              </button>
            </div>
          ) : null}
        </>
      )}
    </aside>
  );
}

// 화면 폭 1400 이상인지 — 서버와 첫 그림은 「아니오」(그리지 않음), 브라우저에서 폭을 안 뒤에 바뀐다
const hasMatchMedia = () => typeof window.matchMedia === "function";
function subscribeWide(onChange: () => void) {
  if (!hasMatchMedia()) return () => {};
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const wideNow = () => hasMatchMedia() && window.matchMedia(WIDE_QUERY).matches;
const wideOnServer = () => false;

export function SideFloatBanner({ slides }: { slides: readonly MainBannerSlide[] }) {
  const wide = useSyncExternalStore(subscribeWide, wideNow, wideOnServer);
  if (!wide || slides.length === 0) return null;
  return <FloatBanner slides={slides} />;
}
