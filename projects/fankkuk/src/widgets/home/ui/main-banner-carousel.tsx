"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import type { MainBannerSlide } from "../model/main-banners";
import c from "./main-banner-carousel.module.css";

// 메인(`/`) 배너 넘김 칸(명세 docs/ux/pages/home.md 요소 3 · 시안 home-main-carousel-20261206 mockup.css 「A. 배너 넘김 칸」).
// 가운데 장 = 본문 폭, 양옆 장이 흐리게 엿보이고 끝없이 이어진다. 짙은 큰 화살표(엿보는 칸 가운데) + 아래 점. 자동 넘김은 없다.
// 한 장이면(`banner-single`) 화살표·점·흐림 없이 가운데 한 장.
// 운영자 배너 넘김(widgets/banner-carousel)과는 따로다 — 그쪽은 6초 자동 넘김·두 장 거울이고 여러 화면이 같이 쓴다.
// 끝없이 이어지게: 목록을 세 벌 이어 그리고 가운데 벌에서 시작한다. 넘김이 끝난 뒤 가운데 벌 밖이면 움직임 없이 같은 그림의 가운데 벌 자리로 옮긴다.
// 자리 계산은 CSS 가 한다(--i 번째 장이 가운데) — 폭이 바뀌어도 다시 잴 것이 없다.

/** 넘김 시간 — CSS .track[data-animate] 의 transition 과 같은 값. 끝난 뒤 가운데 벌로 옮기는 시점이다 */
const MOVE_MS = 450;
/** 이만큼 옆으로 끌면 넘긴다(px). 짧게 건드린 것은 제자리로 돌아온다 */
const SWIPE_PX = 48;
/** 손가락·마우스가 이만큼 움직여야 끌기로 본다 — 그 전에는 누르기(링크) */
const DRAG_START_PX = 8;

const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function ArrowGlyph({ dir }: { dir: "prev" | "next" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={dir === "prev" ? "M20 12H4.5M9.5 7 4.5 12l5 5" : "M4 12h15.5M14.5 7l5 5-5 5"} />
    </svg>
  );
}

function SlideBody({ slide, active, eager }: { slide: MainBannerSlide; active: boolean; eager: boolean }) {
  const img = <img className={c.img} src={slide.src} width={slide.width} height={slide.height} alt={slide.alt} loading={eager ? "eager" : "lazy"} draggable={false} />;
  if (!slide.href) return img;
  // 엿보는 장의 링크는 Tab 순서에서 뺀다(가운데 장만 들어간다). 엿보는 장을 누르면 링크로 가지 않고 그 장이 가운데로 온다
  return (
    <Link className={c.link} href={slide.href} tabIndex={active ? undefined : -1} draggable={false}>
      {img}
    </Link>
  );
}

export function MainBannerCarousel({ slides, label = "팬꾹 안내 배너" }: { slides: readonly MainBannerSlide[]; label?: string }) {
  const n = slides.length;
  const [pos, setPos] = useState(n); // 세 벌 중 가운데 벌의 첫 장
  const [animate, setAnimate] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const moving = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; on: boolean } | null>(null);
  const swallowClick = useRef(false);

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
      <section className={c.root} aria-label={label} data-single="">
        <div className={c.single}>
          <SlideBody slide={only} active eager />
        </div>
      </section>
    );
  }

  const current = pos % n;
  const copies = [0, 1, 2].flatMap((k) => slides.map((slide, i) => ({ slide, v: k * n + i })));

  return (
    <section className={c.root} aria-roledescription="캐러셀" aria-label={label}>
      <div className={c.area}>
        <div
          className={c.viewport}
          aria-live="polite"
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
      </div>
    </section>
  );
}
