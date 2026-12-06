// World News Summary for Sunday, 6 December 2026
// Pure Node 22 TypeScript (standard library only) -> 1024x1024 PNG

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;

// RGBA framebuffer
const buf = new Uint8Array(W * H * 4);

// Deterministic PRNG (Mulberry32)
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function blendPixel(x: number, y: number, r: number, g: number, b: number, a: number): void {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || ix >= W || iy < 0 || iy >= H || a <= 0) return;
  const idx = (iy * W + ix) * 4;
  const alpha = a > 1 ? 1 : a;
  const inv = 1 - alpha;
  buf[idx] = Math.round(buf[idx]! * inv + r * alpha);
  buf[idx + 1] = Math.round(buf[idx + 1]! * inv + g * alpha);
  buf[idx + 2] = Math.round(buf[idx + 2]! * inv + b * alpha);
  buf[idx + 3] = 255;
}

function fillRect(x: number, y: number, w: number, h: number, r: number, g: number, b: number, a = 1): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      blendPixel(px, py, r, g, b, a);
    }
  }
}

function strokeRect(x: number, y: number, w: number, h: number, t: number, r: number, g: number, b: number, a = 1): void {
  fillRect(x, y, w, t, r, g, b, a);
  fillRect(x, y + h - t, w, t, r, g, b, a);
  fillRect(x, y, t, h, r, g, b, a);
  fillRect(x + w - t, y, t, h, r, g, b, a);
}

function fillCircle(cx: number, cy: number, rad: number, r: number, g: number, b: number, a = 1): void {
  const x0 = Math.max(0, Math.floor(cx - rad - 1));
  const y0 = Math.max(0, Math.floor(cy - rad - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + rad + 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + rad + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
      if (d <= rad - 0.5) {
        blendPixel(px, py, r, g, b, a);
      } else if (d < rad + 0.5) {
        blendPixel(px, py, r, g, b, a * (rad + 0.5 - d));
      }
    }
  }
}

function drawLine(x0: number, y0: number, x1: number, y1: number, thick: number, r: number, g: number, b: number, a = 1): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len * 1.5));
  const rad = thick * 0.5;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillCircle(x0 + dx * t, y0 + dy * t, rad, r, g, b, a);
  }
}

function fillPolygon(pts: [number, number][], r: number, g: number, b: number, a = 1): void {
  if (pts.length < 3) return;
  let minY = H, maxY = 0;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(H - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1p] = pts[i]!;
      const [x2, y2p] = pts[(i + 1) % pts.length]!;
      if ((y1p <= y + 0.5 && y2p > y + 0.5) || (y2p <= y + 0.5 && y1p > y + 0.5)) {
        xs.push(x1 + ((y + 0.5 - y1p) * (x2 - x1)) / (y2p - y1p));
      }
    }
    xs.sort((u, v) => u - v);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = Math.max(0, Math.floor(xs[i]!));
      const xb = Math.min(W - 1, Math.ceil(xs[i + 1]!));
      for (let x = xa; x <= xb; x++) {
        blendPixel(x, y, r, g, b, a);
      }
    }
  }
}

// 5x7 crisp bitmap font (ASCII 32..90 + lowercase mapped to uppercase)
const FONT: Record<string, string[]> = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00110', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '/': ['00001', '00010', '00100', '00100', '01000', '10000', '00000'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'I': ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  'J': ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

function drawText(text: string, x: number, y: number, scale: number, r: number, g: number, b: number, a = 1): void {
  const upper = text.toUpperCase();
  let cx = x;
  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i]!;
    const glyph = FONT[ch] ?? FONT[' ']!;
    for (let row = 0; row < 7; row++) {
      const line = glyph[row]!;
      for (let col = 0; col < 5; col++) {
        if (line[col] === '1') {
          fillRect(cx + col * scale, y + row * scale, scale, scale, r, g, b, a);
        }
      }
    }
    cx += 6 * scale;
  }
}

function measureText(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

function drawCenteredText(text: string, cx: number, y: number, scale: number, r: number, g: number, b: number, a = 1): void {
  const w = measureText(text, scale);
  drawText(text, Math.round(cx - w / 2), y, scale, r, g, b, a);
}

// 1. Paper background with subtle archival newsprint grain
const rng = mulberry32(20261206);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const n = (rng() - 0.5) * 8;
    const idx = (y * W + x) * 4;
    buf[idx] = clamp(Math.round(246 + n), 0, 255);
    buf[idx + 1] = clamp(Math.round(241 + n), 0, 255);
    buf[idx + 2] = clamp(Math.round(230 + n), 0, 255);
    buf[idx + 3] = 255;
  }
}

// 2. Masthead
fillRect(28, 24, W - 56, 4, 24, 24, 28);
drawCenteredText('WORLD NEWS IN ONE PICTURE', W / 2, 36, 2, 140, 35, 35);
drawCenteredText('SUNDAY, 6 DECEMBER 2026', W / 2, 62, 6, 20, 22, 26);
fillRect(28, 114, W - 56, 2, 24, 24, 28);
drawCenteredText('AMERICAS  -  SOUTH ASIA  -  MIDDLE EAST  -  EUROPE  -  TECH & AI  -  SPORTS & SCIENCE', W / 2, 124, 2, 70, 72, 78);
fillRect(28, 146, W - 56, 3, 24, 24, 28);

// Helper for drawing a 2x3 panel grid
interface Panel {
  col: number;
  row: number;
  badge: string;
  badgeColor: [number, number, number];
  headline: string;
  line1: string;
  line2: string;
  drawArt: (x: number, y: number, w: number, h: number) => void;
}

const panels: Panel[] = [
  {
    col: 0,
    row: 0,
    badge: 'USA  -  JUSTICE',
    badgeColor: [165, 36, 36],
    headline: 'FIRST US FIRING SQUAD',
    line1: 'EX-MAJ NIDAL HASAN EXECUTED',
    line2: 'AT FORT HOOD, FIRST SINCE 1945',
    drawArt: (x, y, w, h) => {
      // Dusk sky gradient
      for (let py = 0; py < h; py++) {
        const t = py / h;
        fillRect(x, y + py, w, 1, Math.round(35 + t * 55), Math.round(45 + t * 40), Math.round(75 + t * 35));
      }
      // Courthouse / Fort pillars
      fillRect(x + 20, y + h - 42, w - 40, 42, 42, 40, 48);
      fillPolygon([[x + 14, y + h - 42], [x + w / 2, y + h - 78], [x + w - 14, y + h - 42]], 58, 55, 65);
      for (let i = 0; i < 5; i++) {
        fillRect(x + 36 + i * 52, y + h - 42, 14, 42, 215, 210, 200);
      }
      // Scales of justice icon
      drawLine(x + w / 2, y + 22, x + w / 2, y + 66, 3, 235, 195, 95);
      drawLine(x + w / 2 - 36, y + 32, x + w / 2 + 36, y + 32, 3, 235, 195, 95);
      drawLine(x + w / 2 - 36, y + 32, x + w / 2 - 46, y + 54, 2, 235, 195, 95);
      drawLine(x + w / 2 - 36, y + 32, x + w / 2 - 26, y + 54, 2, 235, 195, 95);
      drawLine(x + w / 2 + 36, y + 32, x + w / 2 + 26, y + 54, 2, 235, 195, 95);
      drawLine(x + w / 2 + 36, y + 32, x + w / 2 + 46, y + 54, 2, 235, 195, 95);
      fillCircle(x + w / 2 - 36, y + 56, 10, 235, 195, 95);
      fillCircle(x + w / 2 + 36, y + 56, 10, 235, 195, 95);
    },
  },
  {
    col: 1,
    row: 0,
    badge: 'PAKISTAN  -  SECURITY',
    badgeColor: [180, 92, 24],
    headline: 'REKO DIQ MINE RAID',
    line1: 'BARRICK HALTS BALOCHISTAN',
    line2: 'MINE AFTER 8 HOSTAGES KILLED',
    drawArt: (x, y, w, h) => {
      // Desert mountain sky
      for (let py = 0; py < h; py++) {
        const t = py / h;
        fillRect(x, y + py, w, 1, Math.round(215 - t * 35), Math.round(150 - t * 40), Math.round(95 - t * 25));
      }
      // Desert mountains
      fillPolygon([[x, y + h], [x + 65, y + 55], [x + 145, y + h]], 135, 88, 55);
      fillPolygon([[x + 95, y + h], [x + 195, y + 40], [x + w, y + h]], 110, 70, 44);
      // Mine headframe & suspended alert
      drawLine(x + 120, y + h - 10, x + 140, y + 46, 4, 40, 42, 48);
      drawLine(x + 160, y + h - 10, x + 140, y + 46, 4, 40, 42, 48);
      fillCircle(x + 140, y + 46, 11, 220, 165, 45);
      fillCircle(x + 140, y + 46, 5, 40, 42, 48);
      // Warning triangle
      fillPolygon([[x + w - 58, y + 26], [x + w - 82, y + 70], [x + w - 34, y + 70]], 215, 48, 38);
      fillRect(x + w - 60, y + 40, 4, 16, 255, 255, 255);
      fillRect(x + w - 60, y + 60, 4, 5, 255, 255, 255);
    },
  },
  {
    col: 2,
    row: 0,
    badge: 'MIDDLE EAST  -  OIL',
    badgeColor: [148, 52, 92],
    headline: 'GAZA STRIKES & OIL $91',
    line1: 'AIRSTRIKES HIT GAZA CITY',
    line2: 'BRENT CRUDE TOPS $91/BBL',
    drawArt: (x, y, w, h) => {
      // Night/amber sky
      for (let py = 0; py < h; py++) {
        const t = py / h;
        fillRect(x, y + py, w, 1, Math.round(48 + t * 65), Math.round(35 + t * 35), Math.round(45 + t * 20));
      }
      // City skyline silhouette
      const blds = [
        [18, 55, 28], [50, 75, 26], [82, 48, 30], [118, 68, 25], [150, 42, 32],
      ];
      for (const [bx, bh, bw] of blds) {
        fillRect(x + bx, y + h - bh, bw, bh, 28, 28, 34);
      }
      // Oil barrel + rising price arrow on right
      fillRect(x + w - 88, y + 44, 46, 62, 32, 36, 44);
      fillRect(x + w - 91, y + 54, 52, 4, 210, 170, 60);
      fillRect(x + w - 91, y + 84, 52, 4, 210, 170, 60);
      drawLine(x + w - 75, y + 36, x + w - 45, y + 18, 4, 235, 85, 65);
      fillPolygon([[x + w - 40, y + 15], [x + w - 54, y + 16], [x + w - 44, y + 28]], 235, 85, 65);
    },
  },
  {
    col: 0,
    row: 1,
    badge: 'EUROPE  -  UKRAINE',
    badgeColor: [34, 86, 148],
    headline: 'NO WINTER PEACE TALKS',
    line1: 'CIA: PUTIN UNLIKELY TO TALK',
    line2: 'BEFORE WINTER ENDS; STRIKES',
    drawArt: (x, y, w, h) => {
      // Cold winter blue sky
      for (let py = 0; py < h; py++) {
        const t = py / h;
        fillRect(x, y + py, w, 1, Math.round(32 + t * 40), Math.round(58 + t * 55), Math.round(98 + t * 55));
      }
      // Snow ground
      fillRect(x, y + h - 30, w, 30, 230, 238, 246);
      // Ukraine & Russia simplified map/arc
      fillCircle(x + 82, y + 66, 26, 235, 195, 60, 0.9);
      fillCircle(x + 82, y + 66, 18, 45, 105, 195, 0.9);
      // Long-range arc
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const ax = x + 85 + t * 125;
        const ay = y + 64 - Math.sin(t * Math.PI) * 42;
        fillCircle(ax, ay, 2.5, 240, 90, 75);
      }
      fillCircle(x + 210, y + 64, 8, 220, 55, 55);
      // Snowflakes
      for (let i = 0; i < 14; i++) {
        fillCircle(x + 20 + ((i * 47) % (w - 40)), y + 16 + ((i * 31) % 60), 2, 240, 246, 255, 0.8);
      }
    },
  },
  {
    col: 1,
    row: 1,
    badge: 'TECH & AI  -  GLOBAL',
    badgeColor: [24, 128, 112],
    headline: 'AI ENCRYPTION RACE',
    line1: 'OPENAI & ANTHROPIC SPEED UP',
    line2: '2027 SECURITY; UK AI WARNING',
    drawArt: (x, y, w, h) => {
      // Deep cyber teal background
      for (let py = 0; py < h; py++) {
        const t = py / h;
        fillRect(x, y + py, w, 1, Math.round(14 + t * 18), Math.round(48 + t * 38), Math.round(62 + t * 40));
      }
      // Circuit lines
      for (let i = 0; i < 5; i++) {
        drawLine(x + 24, y + 28 + i * 20, x + w - 24, y + 28 + i * 20, 1.5, 50, 185, 165, 0.35);
      }
      // Padlock / Shield in center
      const cx = x + w / 2;
      const cy = y + h / 2 + 6;
      fillCircle(cx, cy - 22, 18, 95, 225, 200);
      fillCircle(cx, cy - 22, 11, 20, 62, 76);
      fillRect(cx - 26, cy - 16, 52, 42, 95, 225, 200);
      fillCircle(cx, cy + 2, 6, 20, 62, 76);
      fillRect(cx - 2, cy + 5, 4, 12, 20, 62, 76);
    },
  },
  {
    col: 2,
    row: 1,
    badge: 'SPORTS & SCIENCE',
    badgeColor: [102, 68, 158],
    headline: 'UFC UPSET & QUANTUM',
    line1: 'KOPYLOV BEATS ADESANYA;',
    line2: 'NEW DARK ENERGY & SC CLUES',
    drawArt: (x, y, w, h) => {
      // Split purple/indigo cosmos & arena
      for (let py = 0; py < h; py++) {
        const t = py / h;
        fillRect(x, y + py, w, 1, Math.round(38 + t * 26), Math.round(26 + t * 24), Math.round(78 + t * 42));
      }
      // Left: Octagon ring icon
      const lx = x + 78;
      const ly = y + h / 2;
      fillCircle(lx, ly, 36, 220, 75, 85, 0.25);
      fillCircle(lx, ly, 26, 235, 185, 70, 0.9);
      fillCircle(lx, ly, 18, 42, 30, 82);
      drawText('UFC', lx - 16, ly - 7, 2, 255, 240, 200);
      // Right: Atom / Cosmos orbits
      const rx = x + w - 78;
      const ry = y + h / 2;
      for (let a = 0; a < 36; a++) {
        const ang = (a / 36) * Math.PI * 2;
        fillCircle(rx + Math.cos(ang) * 30, ry + Math.sin(ang) * 12, 2, 130, 220, 255);
        fillCircle(rx + Math.cos(ang) * 12, ry + Math.sin(ang) * 30, 2, 180, 150, 255);
      }
      fillCircle(rx, ry, 7, 255, 235, 140);
    },
  },
];

const marginX = 28;
const startY = 164;
const gapX = 16;
const gapY = 16;
const panelW = Math.floor((W - marginX * 2 - gapX * 2) / 3); // 312
const panelH = 390;

for (const p of panels) {
  const px = marginX + p.col * (panelW + gapX);
  const py = startY + p.row * (panelH + gapY);

  // Panel card background & crisp border
  fillRect(px, py, panelW, panelH, 253, 250, 244);
  strokeRect(px, py, panelW, panelH, 2, 32, 34, 40);

  // Top badge
  const [br, bg, bb] = p.badgeColor;
  fillRect(px + 10, py + 10, panelW - 20, 24, br, bg, bb);
  drawCenteredText(p.badge, px + panelW / 2, py + 15, 2, 255, 255, 255);

  // Illustration area
  const artX = px + 10;
  const artY = py + 42;
  const artW = panelW - 20;
  const artH = 210;
  p.drawArt(artX, artY, artW, artH);
  strokeRect(artX, artY, artW, artH, 1, 40, 42, 48);

  // Headline & summary text
  drawCenteredText(p.headline, px + panelW / 2, py + 268, 2, 20, 22, 28);
  fillRect(px + 24, py + 290, panelW - 48, 2, br, bg, bb);
  drawCenteredText(p.line1, px + panelW / 2, py + 308, 2, 45, 48, 54);
  drawCenteredText(p.line2, px + panelW / 2, py + 334, 2, 45, 48, 54);
}

// Footer
fillRect(28, H - 44, W - 56, 2, 24, 24, 28);
drawCenteredText('6 DECEMBER 2026  -  WORLD NEWS SUMMARY', W / 2, H - 32, 2, 60, 62, 68);

// Encode PNG (RGBA, 8-bit, filter 0)
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c ^= data[i]!;
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

const raw = new Uint8Array(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0; // filter None
  raw.set(buf.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1);
}

const ihdr = new Uint8Array(13);
const ihdrView = new DataView(ihdr.buffer);
ihdrView.setUint32(0, W, false);
ihdrView.setUint32(4, H, false);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const idat = deflateSync(raw, { level: 9 });
const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pngBytes = Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', new Uint8Array(0))]);

const outPath = process.env.ENTRY_OUT ?? join(process.env.MAKEFUN_OUTPUT_DIR ?? '/output', 'entry.png');
mkdirSync(join(outPath, '..'), { recursive: true });
writeFileSync(outPath, pngBytes);
