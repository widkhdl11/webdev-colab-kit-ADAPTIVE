"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { bannerLinkKind } from "@/entities/banner/model/banner";
import { BannerPicture } from "@/entities/banner/ui/banner-picture";
import type { MainBannerSlide } from "../model/main-banners";
import c from "./main-banner-carousel.module.css";

// 메인(`/`) 배너 넘김 칸(명세 docs/ux/pages/home.md 요소 3 · 시안 home-main-carousel-20261206 mockup.css 「A. 배너 넘김 칸」).
// 가운데 장 = 본문 폭, 양옆 장이 흐리게 엿보이고 끝없이 이어진다. 짙은 큰 화살표(엿보는 칸 가운데) + 아래 점.
// 7초마다 다음 장으로 자동 넘김(2026-12-09 사용자 「메인배너 슬라이드는 7초에 한번씩」) — design-prompt 10-4: 점 줄 끝 멈춤/다시 시작 단추 +
// 마우스를 올린 동안·초점이 안에 있는 동안·끄는 동안·탭이 안 보일 때 멈춤. 12-3·12-9: 움직임 줄이기면 처음부터 멈춤.
// 한 장이면(`banner-single`) 화살표·점·흐림 없이 가운데 한 장.
// 2026-12-08 부터 큰 배너를 그리는 자리는 모두 이 부품이다 — 메인·팬 홈·크리에이터 홈·크리에이터 찾기(docs/specs/banners.md INV-Y7·Y8·Y11).
// fit: "wide" 는 메인처럼 본문 기둥 밖으로 양옆 장이 엿보이는 칸, "column" 은 본문 기둥 폭 그대로(로그인 후 화면·크리에이터 찾기 — 사이드바 옆 좁은 본문).
// 장 그림은 배너 그림 부품(BannerPicture)이 그린다 — 「광고」 꼬리표(INV-Y7)도 그 부품이. 링크 갈래는 여기서 다시 가른다(INV-Y3):
// 팬꾹 안 주소는 같은 탭, https 바깥 주소만 새 탭 + noopener noreferrer, 규칙 밖이면 링크 없이 그림만.
// 끝없이 이어지게: 목록을 세 벌 이어 그리고 가운데 벌에서 시작한다. 넘김이 끝난 뒤 가운데 벌 밖이면 움직임 없이 같은 그림의 가운데 벌 자리로 옮긴다.
// 자리 계산은 CSS 가 한다(--i 번째 장이 가운데) — 폭이 바뀌어도 다시 잴 것이 없다.

/** 넘김 시간 — CSS .track[data-animate] 의 transition 과 같은 값. 끝난 뒤 가운데 벌로 옮기는 시점이다 */
const MOVE_MS = 450;
/** 이만큼 옆으로 끌면 넘긴다(px). 짧게 건드린 것은 제자리로 돌아온다 */
const SWIPE_PX = 48;
/** 손가락·마우스가 이만큼 움직여야 끌기로 본다 — 그 전에는 누르기(링크) */
const DRAG_START_PX = 8;
/** 자동 넘김 간격 — 넘김이 시작되는 사이 */
const AUTO_MS = 7000;

const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function ArrowGlyph({ dir }: { dir: "prev" | "next" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={dir === "prev" ? "M20 12H4.5M9.5 7 4.5 12l5 5" : "M4 12h15.5M14.5 7l5 5-5 5"} />
    </svg>
  );
}

function SlideBody({ slide, active, eager }: { slide: MainBannerSlide; active: boolean; eager: boolean }) {
  const img = (
    <BannerPicture
      imgClassName={c.img}
      src={slide.src}
      width={slide.width}
      height={slide.height}
      alt={slide.alt}
      isAd={slide.isAd === true}
      loading={eager ? "eager" : "lazy"}
      draggable={false}
    />
  );
  const kind = slide.href ? bannerLinkKind(slide.href) : null;
  if (!slide.href || kind === null) return img;
  // 엿보는 장의 링크는 Tab 순서에서 뺀다(가운데 장만 들어간다). 엿보는 장을 누르면 링크로 가지 않고 그 장이 가운데로 온다
  if (kind === "external") {
    return (
      <a className={c.link} href={slide.href} target="_blank" rel="noopener noreferrer" tabIndex={active ? undefined : -1} draggable={false}>
        {img}
        <span className="sr-only">(새 탭에서 열림)</span>
      </a>
    );
  }
  return (
    <Link className={c.link} href={slide.href} tabIndex={active ? undefined : -1} draggable={false}>
      {img}
    </Link>
  );
}

type Props = {
  slides: readonly MainBannerSlide[];
  label?: string;
  /** wide: 기둥 밖으로 양옆 장이 엿보인다(메인) · column: 본문 기둥 폭 그대로(로그인 후 화면·크리에이터 찾기) */
  fit?: "wide" | "column";
};

export function MainBannerCarousel({ slides, label = "팬꾹 안내 배너", fit = "wide" }: Props) {
  const n = slides.length;
  const [pos, setPos] = useState(n); // 세 벌 중 가운데 벌의 첫 장
  const [animate, setAnimate] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const moving = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; on: boolean } | null>(null);
  const swallowClick = useRef(false);
  const [paused, setPaused] = useState(false);
  const [hold, setHold] = useState(false);
  const [docHidden, setDocHidden] = useState(false);

  useEffect(() => {
    const q = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    if (q?.matches) setPaused(true);
    // 보는 도중에 「움직임 줄이기」를 켜도 멈춘다 — 다시 시작은 사용자가 단추로
    const onChange = () => {
      if (q?.matches) setPaused(true);
    };
    q?.addEventListener("change", onChange);
    const onVis = () => setDocHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      q?.removeEventListener("change", onChange);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => () => {
    if (settle.current) clearTimeout(settle.current);
  }, []);

  const setDrag = (px: number) => track.current?.style.setProperty("--drag", `${px}px`);

  /** 가운데 벌 밖에 멈췄으면 같은 그림의 가운데 벌 자리로 — 움직임 없이 */
  const normalize = useCallback(
    (p: number) => {
      const real = (((p - n) % n) + n) % n;
      return n + real;
    },
    [n],
  );

  const moveTo = useCallback(
    (target: number) => {
      if (n < 2) return;
      if (settle.current) clearTimeout(settle.current);
      if (reducedMotion()) {
        // 움직임 줄이기 — 바로 옮긴다(12-9)
        moving.current = false;
        setAnimate(false);
        setDrag(0);
        setPos(normalize(target));
        return;
      }
      moving.current = true;
      setAnimate(true);
      setDrag(0);
      setPos(target);
      settle.current = setTimeout(() => {
        moving.current = false;
        setAnimate(false);
        setPos((p) => normalize(p));
      }, MOVE_MS + 50);
    },
    [n, normalize],
  );

  const running = n > 1 && !paused && !hold && !docHidden;
  useEffect(() => {
    if (!running) return;
    // pos 가 바뀌면(손으로 넘겨도) 처음부터 다시 7초
    const timer = window.setTimeout(() => {
      if (!moving.current && !drag.current) moveTo(pos + 1);
    }, AUTO_MS);
    return () => window.clearTimeout(timer);
  }, [running, pos, moveTo]);

  const step = (delta: -1 | 1) => {
    if (moving.current) return;
    moveTo(pos + delta);
  };

  // ── 끌어 넘기기(손가락·마우스). 세로로 움직이면 페이지 스크롤에 넘긴다(touch-action: pan-y) ──
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (n < 2 || moving.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) < Math.abs(dy)) return;
      d.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setAnimate(false);
    }
    d.dx = dx;
    setDrag(dx);
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId || !d.on) return;
    swallowClick.current = true; // 끌기를 마친 자리의 링크가 눌리지 않게
    if (!cancelled && Math.abs(d.dx) >= SWIPE_PX) {
      moveTo(pos + (d.dx < 0 ? 1 : -1));
      return;
    }
    // 제자리로
    if (!reducedMotion()) setAnimate(true);
    setDrag(0);
  };
  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  if (n === 0) return null;

  if (n === 1) {
    const only = slides[0]!;
    return (
      <section className={c.root} aria-label={label} data-single="" data-fit={fit} data-banner-slot="">
        <div className={c.single}>
          <SlideBody slide={only} active eager />
        </div>
      </section>
    );
  }

  const current = pos % n;
  const copies = [0, 1, 2].flatMap((k) => slides.map((slide, i) => ({ slide, v: k * n + i })));

  return (
    <section
      className={c.root}
      aria-roledescription="캐러셀"
      aria-label={label}
      data-fit={fit}
      data-banner-slot=""
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHold(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setHold(false);
      }}
      onFocus={(e) => {
        // 키보드 초점만 멈춘다 — 마우스로 화살표·점을 누른 뒤 남은 초점 때문에 계속 멈춰 있지 않게
        if (e.target.matches(":focus-visible")) setHold(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHold(false);
      }}
    >
      <div className={c.area}>
        <div
          className={c.viewport}
          aria-live={running ? "off" : "polite"}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e, false)}
          onPointerCancel={(e) => endDrag(e, true)}
          onClickCapture={onClickCapture}
          onDragStart={(e) => e.preventDefault()}
        >
          <div ref={track} className={c.track} style={{ "--i": pos } as CSSProperties} data-animate={animate ? "" : undefined}>
            {copies.map(({ slide, v }) => {
              const active = v === pos;
              return (
                <div
                  key={v}
                  className={c.slide}
                  role="group"
                  aria-roledescription="슬라이드"
                  aria-label={`${(v % n) + 1} / ${n}`}
                  aria-hidden={active ? undefined : true}
                  data-active={active ? "" : undefined}
                  onClickCapture={
                    active
                      ? undefined
                      : (e) => {
                          // 엿보는 장을 누르면 그 장이 가운데로(링크로 가지 않는다)
                          e.preventDefault();
                          if (!moving.current && Math.abs(v - pos) === 1) moveTo(v);
                        }
                  }
                >
                  <SlideBody slide={slide} active={active} eager={v === n} />
                </div>
              );
            })}
          </div>
        </div>
        <button type="button" className={`${c.arrow} ${c.prev}`} aria-label="이전 배너" onClick={() => step(-1)}>
          <ArrowGlyph dir="prev" />
        </button>
        <button type="button" className={`${c.arrow} ${c.next}`} aria-label="다음 배너" onClick={() => step(1)}>
          <ArrowGlyph dir="next" />
        </button>
      </div>
      <div className={c.dots}>
        {slides.map((slide, k) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`${k + 1}번째 배너 보기`}
            aria-current={k === current ? "true" : undefined}
            onClick={() => {
              // 멈춰 있을 때는 늘 가운데 벌에 있다 — 그 벌의 k 번째 장으로
              if (k !== current && !moving.current) moveTo(n + k);
            }}
          />
        ))}
        <button type="button" className={c.pause} aria-label={paused ? "자동 넘김 다시 시작" : "자동 넘김 멈추기"} onClick={() => setPaused((p) => !p)}>
          {paused ? (
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
              <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
            </svg>
          )}
        </button>
      </div>
    </section>
  );
}
