// 메인 히어로 배경 SVG 생성기 — 요소 표 → SVG, 그리고 규칙 검사(겹침·비울 영역·아래 30%)
import fs from 'node:fs';

// ── 색: #89CFF0 (H199 S77 L74) 한 색을 명도 5단계로
const hsl = (h, s, l) => {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [0, 8, 4].map(n => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('');
};
const C = { 1: hsl(199, 77, 97), 2: hsl(199, 77, 93), 3: hsl(199, 77, 85), 4: hsl(199, 77, 74), 5: hsl(199, 77, 62) };

// ── 아이콘: 100 단위 정사각 기준, 가운데 (0,0). body = 실루엣(옆면에도 씀), det = 앞면 위 밝은 무늬
const ICON = {
  gift: { w: 92, h: 92,
    body: `<rect x="-40" y="-18" width="80" height="58" rx="9"/><rect x="-46" y="-34" width="92" height="22" rx="8"/><ellipse cx="-15" cy="-40" rx="15" ry="10" transform="rotate(-20 -15 -40)"/><ellipse cx="15" cy="-40" rx="15" ry="10" transform="rotate(20 15 -40)"/>`,
    det: `<rect x="-7" y="-34" width="14" height="74" rx="3"/><circle cx="0" cy="-37" r="7"/>` },
  envelope: { w: 96, h: 66,
    body: `<rect x="-48" y="-33" width="96" height="66" rx="11"/>`,
    det: `<path d="M-40 -25 Q-38 -27 -35 -25 L0 1 L35 -25 Q38 -27 40 -25 Q42 -22 39 -19 L4 9 Q0 12 -4 9 L-39 -19 Q-42 -22 -40 -25Z"/>` },
  heart: { w: 90, h: 80,
    body: `<path d="M0 38 C-8 32 -45 10 -45 -14 C-45 -30 -33 -40 -21 -40 C-11 -40 -4 -34 0 -27 C4 -34 11 -40 21 -40 C33 -40 45 -30 45 -14 C45 10 8 32 0 38Z"/>`,
    det: `<ellipse cx="-24" cy="-20" rx="9" ry="6" transform="rotate(-35 -24 -20)"/>` },
  parcel: { w: 88, h: 70,
    body: `<rect x="-44" y="-35" width="88" height="70" rx="9"/>`,
    det: `<rect x="-11" y="-35" width="22" height="30" rx="3"/><rect x="12" y="10" width="24" height="15" rx="4"/>` },
  bow: { w: 96, h: 76,
    body: `<ellipse cx="-24" cy="-12" rx="24" ry="17" transform="rotate(-18 -24 -12)"/><ellipse cx="24" cy="-12" rx="24" ry="17" transform="rotate(18 24 -12)"/><path d="M-8 0 L-26 34 Q-24 38 -19 37 L-2 12Z"/><path d="M8 0 L26 34 Q24 38 19 37 L2 12Z"/><circle cx="0" cy="-6" r="13"/>`,
    det: `<circle cx="-4" cy="-10" r="5"/>` },
};
const DECO = {
  sparkle: `<path d="M0 -50 C6 -10 10 -6 50 0 C10 6 6 10 0 50 C-6 10 -10 6 -50 0 C-10 -6 -6 -10 0 -50Z"/>`,
  heart: ICON.heart.body,
  dot: `<circle r="34"/>`,
};

// 두 판의 요소 표 (이름, 종류, x, y, 크기, 회전). 그림은 높이에 맞춰 원래 크기로 깔린다(늘리지 않음).
// PC 판: 2560 폭, 가운데 정렬 — 화면 x → 판 x = 화면 x + (2560 − 화면 폭)/2. 1440 화면은 판 560..2000 을 본다.
// 비울 영역은 768·880·1024·1440·1920 폭의 문구·고양이 자리를 판 좌표로 옮겨 모두 합친 것.
const deskZones = () => {
  const out = [];
  const m = 24; // 둘레 5%
  const lay = { 768: [[24, 472], [504, 744]], 880: [[24, 584], [616, 856]], 1024: [[72, 680], [712, 952]], 1440: [[280, 888], [920, 1160]], 1920: [[520, 1128], [1160, 1400]] };
  for (const [w, [c, a]] of Object.entries(lay)) {
    const off = (2560 - +w) / 2;
    out.push({ name: `문구·검색(${w})`, x0: c[0] + off - m, y0: 64 - m, x1: c[1] + off + m, y1: 379 + m });
    out.push({ name: `고양이(${w})`, x0: a[0] + off - m, y0: 102 - m, x1: a[1] + off + m, y1: 342 + m });
  }
  return out;
};
// 모바일 판: 800 폭, 오른쪽 끝 정렬 — 판 x = 800 − (화면 폭 − 화면 x). 고양이는 늘 화면 16..144 × 32..160, 문구는 176 아래.
const mobZones = () => [360, 390, 480, 767].flatMap(w => [
  { name: `고양이(${w})`, x0: 800 - w - 20, y0: 32 - 19.5, x1: 800 - w + 144 + 19.5, y1: 160 + 19.5 },
  { name: `문구·검색(${w})`, x0: 0, y0: 176 - 19.5, x1: 800, y1: 442 + 19.5 },
]);
const PLATES = {
  desktop: {
    W: 2560, H: 475, short: 475, file: 'hero-gifts.svg',
    keepOut: deskZones(),
    curves: [
      `M-80 -60 C 820 -40 1080 120 1030 300 C 990 440 600 520 -80 500 Z`,
      `M2640 -40 C 1740 -60 1460 60 1540 230 C 1610 380 1950 430 2640 400 Z`,
      `M940 -90 C 1260 -80 1560 -40 1680 -90 Z`,
    ],
    items: [
      { id: 'gift-L', kind: 'gift', layer: '큰 아이콘', x: 640, y: 200, size: 190, rot: -12 },
      { id: 'envelope-M', kind: 'envelope', layer: '중간 아이콘', x: 736, y: 40, size: 95, rot: 9 },
      { id: 'gift-M', kind: 'gift', layer: '중간 아이콘', x: 1610, y: 12, size: 95, rot: 15 },
      { id: 'parcel-M', kind: 'parcel', layer: '중간 아이콘', x: 1860, y: 110, size: 95, rot: -7 },
      { id: 'bow-M', kind: 'bow', layer: '중간 아이콘', x: 1950, y: 262, size: 95, rot: 18 },
      { id: 'bow-M2', kind: 'bow', layer: '중간 아이콘', x: 440, y: 72, size: 95, rot: -17 },
      { id: 'envelope-M2', kind: 'envelope', layer: '중간 아이콘', x: 2130, y: 150, size: 95, rot: 13 },
      { id: 'parcel-M2', kind: 'parcel', layer: '중간 아이콘', x: 200, y: 230, size: 95, rot: 5 },
      { id: 'heart-M2', kind: 'heart', layer: '중간 아이콘', x: 2380, y: 90, size: 95, rot: -4 },
      { id: 'sparkle-1', deco: 'sparkle', x: 896, y: 18, size: 28, rot: 4 },
      { id: 'heart-s1', deco: 'heart', x: 1182, y: 20, size: 28, rot: -15 },
      { id: 'dot-1', deco: 'dot', x: 1372, y: 16, size: 20, rot: 0 },
      { id: 'sparkle-2', deco: 'sparkle', x: 1776, y: 300, size: 28, rot: -9 },
      { id: 'sparkle-3', deco: 'sparkle', x: 790, y: 300, size: 28, rot: 12 },
      { id: 'heart-s2', deco: 'heart', x: 2010, y: 40, size: 28, rot: 7 },
      { id: 'sparkle-4', deco: 'sparkle', x: 470, y: 290, size: 28, rot: -6 },
      { id: 'dot-2', deco: 'dot', x: 2210, y: 290, size: 20, rot: 0 },
      { id: 'sparkle-5', deco: 'sparkle', x: 2270, y: 30, size: 28, rot: 9 },
      { id: 'heart-s3', deco: 'heart', x: 330, y: 150, size: 28, rot: 10 },
    ],
  },
  mobile: {
    W: 800, H: 522, short: 390, file: 'hero-gifts-mobile.svg',
    keepOut: mobZones(),
    curves: [
      `M880 -60 C 670 -50 580 90 660 210 C 730 300 830 300 880 290 Z`,
      `M-60 150 C 320 140 610 300 560 440 C 520 540 390 560 -60 540 Z`,
      `M-60 60 C 160 40 300 160 260 320 C 220 460 40 520 -60 500 Z`,
    ],
    items: [
      { id: 'gift-L', kind: 'gift', layer: '큰 아이콘', x: 716, y: 64, size: 156, rot: 9 },
      { id: 'sparkle-1', deco: 'sparkle', x: 618, y: 140, size: 23, rot: 6 },
      { id: 'dot-1', deco: 'dot', x: 618, y: 4, size: 16, rot: 0 },
    ],
  },
};


// 회전한 아이콘의 바깥 상자(옆면 어긋남 포함)
const bbox = (it, short) => {
  const sh = it.kind ? short * 0.02 : 0;
  const s = it.size / 100, d = (it.rot * Math.PI) / 180;
  const [w, h] = it.kind ? [ICON[it.kind].w * s, ICON[it.kind].h * s] : [it.size, it.size];
  const bw = Math.abs(w * Math.cos(d)) + Math.abs(h * Math.sin(d));
  const bh = Math.abs(w * Math.sin(d)) + Math.abs(h * Math.cos(d));
  return { x0: it.x - bw / 2, y0: it.y - bh / 2, x1: it.x + bw / 2 + sh, y1: it.y + bh / 2 + sh };
};
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const problems = [];
for (const [name, P] of Object.entries(PLATES)) {
  const short = P.short, sh = +(short * 0.02).toFixed(1);
  const fadeY = P.H * 0.7, wide = P.W >= P.H * 3;
  const rows = [];
  // 검사 — 겹침, 비울 영역, 아래 30%, 회전 반복, 같은 종류 붙임
  const boxes = P.items.map(it => ({ it, b: bbox(it, short) }));
  boxes.forEach(({ it, b }, i) => {
    for (const k of P.keepOut) if (hit(b, k)) problems.push(`${name}: ${it.id} 가 ${k.name} 비울 영역에 걸림`);
    if (b.y1 > fadeY) problems.push(`${name}: ${it.id} 가 아래 30% 에 걸림 (y1=${b.y1.toFixed(0)} > ${fadeY})`);
    boxes.slice(i + 1).forEach(o => { if (hit(b, o.b)) problems.push(`${name}: ${it.id} ↔ ${o.it.id} 겹침`); });
  });
  const rots = P.items.filter(i => i.kind).map(i => i.rot);
  if (new Set(rots).size !== rots.length) problems.push(`${name}: 회전 각 반복`);
  if (rots.some(r => r < -20 || r > 20)) problems.push(`${name}: 회전 범위 밖`);
  const iconArea = P.items.reduce((a, it) => { const b = bbox(it, short); return a + (b.x1 - b.x0) * (b.y1 - b.y0) * 0.6; }, 0);

  // SVG
  const g = [];
  const defs = [];
  for (const [k, v] of Object.entries(ICON)) {
    defs.push(`<symbol id="${k}" overflow="visible">${v.body}</symbol><symbol id="${k}-d" overflow="visible">${v.det}</symbol>`);
  }
  for (const [k, v] of Object.entries(DECO)) defs.push(`<symbol id="deco-${k}" overflow="visible">${v}</symbol>`);
  const cx = P.W, cy = P.H;
  defs.push(`<radialGradient id="rg1" cx="${0.15}" cy="${0.2}" r="0.6"><stop offset="0" stop-color="${C[2]}"/><stop offset="1" stop-color="${C[2]}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="rg2" cx="${0.85}" cy="${0.15}" r="0.55"><stop offset="0" stop-color="${C[2]}"/><stop offset="1" stop-color="${C[2]}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="rg3" cx="${0.5}" cy="${0.45}" r="0.5"><stop offset="0" stop-color="${C[1]}"/><stop offset="1" stop-color="${C[1]}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="rg4" cx="${0.65}" cy="${0.6}" r="0.45"><stop offset="0" stop-color="${C[2]}" stop-opacity="0.7"/><stop offset="1" stop-color="${C[2]}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.7" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.86" stop-color="#FFFFFF" stop-opacity="0.75"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>`);
  defs.push(`<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.09  0 0 0 0 0.24  0 0 0 0 0.32  0 0 0 0.9 0"/></filter>`);

  g.push(`<g id="bg"><rect width="${cx}" height="${cy}" fill="${C[1]}"/><rect width="${cx}" height="${cy}" fill="url(#rg1)"/><rect width="${cx}" height="${cy}" fill="url(#rg2)"/><rect width="${cx}" height="${cy}" fill="url(#rg3)"/><rect width="${cx}" height="${cy}" fill="url(#rg4)"/></g>`);
  g.push(`<g id="curves" fill="${C[2]}">` + P.curves.map((d, i) => `<path id="curve-${i + 1}" d="${d}" opacity="${[0.9, 0.8, 0.7][i]}"/>`).join('') + `</g>`);
  const edgeOp = it => (wide && (it.x < P.W * 0.15 || it.x > P.W * 0.85) ? 0.6 : 1);
  const icons = [], decos = [];
  for (const it of P.items) {
    const s = it.size / 100, op = edgeOp(it);
    rows.push(`| ${it.id} | ${it.kind ? it.layer : '작은 장식'} | ${it.x} | ${it.y} | ${it.size} | ${it.rot}° | ${it.kind ? `앞 3 · 옆 4 · 무늬 2` : 3}${op < 1 ? ' (끝 15%, 투명도 0.6)' : ''} |`);
    if (it.kind) {
      icons.push(`<g id="${it.id}" opacity="${op}" transform="translate(${it.x} ${it.y})">` +
        `<use href="#${it.kind}" fill="${C[4]}" transform="translate(${sh} ${sh}) rotate(${it.rot}) scale(${s})"/>` +
        `<use href="#${it.kind}" fill="${C[3]}" transform="rotate(${it.rot}) scale(${s})"/>` +
        `<use href="#${it.kind}-d" fill="${C[2]}" transform="rotate(${it.rot}) scale(${s})"/></g>`);
    } else {
      decos.push(`<g id="${it.id}" opacity="${op}" transform="translate(${it.x} ${it.y}) rotate(${it.rot}) scale(${it.size / 100})"><use href="#deco-${it.deco}" fill="${C[3]}"/></g>`);
    }
  }
  g.push(`<g id="icons">${icons.join('')}</g>`);
  g.push(`<g id="decos">${decos.join('')}</g>`);
  g.push(`<rect id="noise" width="${cx}" height="${cy}" filter="url(#grain)" opacity="0.05"/>`);
  g.push(`<rect id="edge-fade" width="${cx}" height="${cy}" fill="url(#fade)"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${P.W} ${P.H}" width="${P.W}" height="${P.H}" preserveAspectRatio="xMidYMid slice"><defs>${defs.join('')}</defs>${g.join('')}</svg>\n`;
  const file = P.file;
  fs.writeFileSync(file, svg);
  console.log(`\n## ${file} — ${P.W}×${P.H}, 옆면 ${sh}px, 아이콘·장식 면적 약 ${((iconArea / (P.W * P.H)) * 100).toFixed(1)}% (화면 밖 잘림 포함)`);
  console.log('| 이름 | 레이어 | x | y | 크기 | 회전 | 명도 |\n|---|---|---|---|---|---|---|\n' + rows.join('\n'));
}
console.log('\n색 5단계:', JSON.stringify(C));
console.log(problems.length ? '\n문제:\n' + problems.join('\n') : '\n검사: 겹침·비울 영역·아래 30%·회전 반복 문제 없음');
