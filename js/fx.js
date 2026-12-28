// 粒子異常體與音效
const TAU = Math.PI * 2, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const hash = i => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
// 每種異常體的形狀：f 是 0 到 1 的位置，i 是編號，t 是秒，回傳 [x, y, 亮度]
const SHAPES = {
  // 兩個錯開的自己，看久了分不出哪個是真的
  mirage(f, i, t) { const g = i % 3, a = f * TAU * 3 + t * .2, w = 1 + .13 * Math.sin(a * 5 + t * 1.3 + g), r = (.36 + g * .09) * w, o = Math.sin(t * .7) * .24 * (g - 1); return [Math.cos(a) * r + o, Math.sin(a) * r, g === 1 ? 1 : .5]; },
  // 硬要穿過每一個點的曲線
  overfit(f, i, t) { if (i % 5 === 0) { const k = i % 14, x = k / 13 * 1.7 - .85; return [x + (hash(i) - .5) * .05, (hash(k + 3) - .5) * 1.05 + (hash(i + 9) - .5) * .05, 1]; } const x = f * 1.7 - .85, p = (x + .85) / 1.7 * 13, k = Math.min(12, Math.floor(p)), m = p - k, s = m * m * (3 - 2 * m), y = (hash(k + 3) * (1 - s) + hash(k + 4) * s - .5) * 1.05; return [x, y + Math.sin(m * TAU + t * 3) * .13, .6]; },
  // 全部擠到一邊的點陣
  bias(f, i, t) { const c = i % 30, r = Math.floor(i / 30) % 30, x = c / 29, y = r / 29, q = Math.pow(x, 2.6 + Math.sin(t * .6) * .7); return [(q * 1.5 - .72), (y - .5) * (1.25 - q * .75) + (q - .5) * .34, .3 + q * .7]; },
  // 一層一層往深處變淡
  vanish(f, i, t) { const l = i % 9, d = ((l + t * .55) % 9) / 9, s = 1 - d * .86, a = f * TAU; const k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return [Math.cos(a) * k * s * .7 + Math.sin(t * .5) * d * .18, Math.sin(a) * k * s * .52 + d * .06, Math.pow(1 - d, 1.5) + .06]; },
  // 不斷被改寫的文字列
  inject(f, i, t) { const row = i % 13, w = .35 + hash(row + Math.floor(t * .8 + hash(row) * 3) * 17) * .65, x = Math.floor(hash(i) * 46) / 46 * w * 1.6 - .8, bad = (row + Math.floor(t * 1.4)) % 13 === 0; return [x + (bad ? .1 : 0), (row / 12 - .5) * 1.15 + (hash(i + 5) - .5) * .028, bad ? 1 : .5]; },
  // 轉動的箱子，看不到裡面
  blackbox(f, i, t) { const e = i % 12, u = hash(i) * 2 - 1, E = [[u, -1, -1], [u, 1, -1], [u, -1, 1], [u, 1, 1], [-1, u, -1], [1, u, -1], [-1, u, 1], [1, u, 1], [-1, -1, u], [1, -1, u], [-1, 1, u], [1, 1, u]][e], a = t * .45, b = .55 + Math.sin(t * .3) * .2; let [x, y, z] = E; [x, z] = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]; [y, z] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)]; const p = 1.25 / (3.4 - z); return [x * p, y * p, .35 + (z + 1.7) / 5]; },
  // 往自己裡面塌陷
  collapse(f, i, t) { const p = (f + t * .045 + hash(i) * .02) % 1, a = p * TAU * 4 + (i % 4) * TAU / 4 + t * .15, r = Math.pow(1 - p, 1.5) * .86 + .02; return [Math.cos(a) * r, Math.sin(a) * r * .78, .25 + p * .75]; },
  // 零：一圈機身，中間一隻會眨、會跟著你看的眼睛
  zero(f, i, t) { const g = i % 10, a = f * TAU * 10 + t * .25; if (g < 5) { const k = .62 + Math.sin(t * 1.1) * .012 + (hash(i) - .5) * .035; return [Math.cos(a) * k, Math.sin(a) * k + Math.sin(t * 1.1) * .02, .42]; } if (g < 7) { const s = Math.floor(hash(i) * 3), b = s * TAU / 3 + hash(i + 4) * 1.3 + t * (s % 2 ? .35 : -.35); return [Math.cos(b) * .78, Math.sin(b) * .78, .7]; } const bl = (t % 4.3) < .16 ? .08 : 1, r = Math.sqrt(hash(i + 2)) * .17, b = hash(i + 6) * TAU; return [Math.cos(b) * r + px * .34, (Math.sin(b) * r) * bl + py * .3 + Math.sin(t * 1.1) * .02, 1]; },
  // 首頁：知識節點的星圖
  core(f, i, t) { const k = i % 61, y = 1 - (k + .5) / 61 * 2, q = Math.sqrt(1 - y * y), a = k * 2.39996 + t * .16, near = i % 4 === 0, k2 = (k + (i % 8 < 4 ? 5 : 8)) % 61, y2 = 1 - (k2 + .5) / 61 * 2, q2 = Math.sqrt(1 - y2 * y2), a2 = k2 * 2.39996 + t * .16, m = near ? 0 : hash(i); const x = Math.cos(a) * q * (1 - m) + Math.cos(a2) * q2 * m, z = Math.sin(a) * q * (1 - m) + Math.sin(a2) * q2 * m, Y = y * (1 - m) + y2 * m, j = near ? .022 : 0; return [x * .74 + (hash(i + 1) - .5) * j, Y * .74 + (hash(i + 2) - .5) * j, (near ? .55 : .2) + (z + 1) * .24]; },
};
let cv, cx, W = 0, H = 0, P = [], shape = 'core', life = 1, flash = 0, wound = 0, px = 0, py = 0, T = 0, last = 0, raf = 0;
export function mount(canvas) {
  if (cv === canvas) return; cv = canvas; if (!cv) { size.disconnect(); cancelAnimationFrame(raf); raf = 0; return; }
  cx = cv.getContext('2d'); size.disconnect(); size.observe(cv); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
}
const size = new ResizeObserver(() => { if (!cv) return; const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); const n = W * H > 160000 ? 1700 : 900; while (P.length < n) P.push({ x: (Math.random() - .5) * 3, y: (Math.random() - .5) * 3, vx: 0, vy: 0 }); P.length = n; if (still) loop(performance.now()); });
export function set(s, l = 1) { shape = SHAPES[s] ? s : 'core'; life = l; if (still && cv && W) loop(performance.now()); }
export function hit(power = 1) { flash = 1; for (const p of P) { const a = Math.random() * TAU, v = Math.random() * .055 * power; p.vx += Math.cos(a) * v; p.vy += Math.sin(a) * v; } }
export function strike() { wound = 1; }
addEventListener('pointermove', e => { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; }, { passive: true });
function loop(now) {
  if (!still) raf = cv ? requestAnimationFrame(loop) : 0;
  const dt = Math.min(.05, (now - last) / 1000); last = now; if (!W || document.hidden) return;
  T += dt; flash *= .93; wound *= .92;
  cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = 'lighter';
  const R = Math.min(W * .52, H * .58) * (1 + wound * .5), N = P.length, f = SHAPES[shape], alive = .16 + .84 * life, big = W > 500 ? 1.6 : 1.15;
  for (let i = 0; i < N; i++) {
    const p = P[i], s = f(i / N, i, still ? 2 : T), dead = hash(i + 77) > alive;
    const tx = dead ? s[0] * 1.9 : s[0], ty = dead ? s[1] * 1.7 + .1 : s[1];
    if (still) { p.x = tx; p.y = ty; } else { p.vx = (p.vx + (tx - p.x) * .035) * .82; p.vy = (p.vy + (ty - p.y) * .035) * .82; p.x += p.vx; p.y += p.vy; }
    const a = Math.min(1, s[2] * (dead ? .16 : 1) + flash * .4), z = (1 + s[2] * 1.5) * big * (1 + flash * .5);
    cx.fillStyle = wound > .12 ? `rgba(255,96,112,${a})` : s[2] > .8 ? `rgba(244,238,255,${a})` : `rgba(166,140,255,${a})`;
    cx.fillRect(W / 2 + (p.x + px * .05 * (1 + s[2])) * R - z / 2, H / 2 + (p.y + py * .05) * R - z / 2, z, z);
  }
}

let ac; const mute = { on: false };
export const setMute = v => mute.on = v;
function tone(f, d = .12, type = 'triangle', v = .12, at = 0, to = f) {
  if (mute.on) return; try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
  } catch { }
}
export const sfx = {
  tap() { tone(520, .05, 'sine', .06); },
  ok(c = 1) { const b = 392 * Math.pow(2, Math.min(c, 9) * 2 / 12); tone(b, .14); tone(b * 1.5, .22, 'triangle', .1, .07); tone(90, .18, 'sine', .22, 0, 40); },
  bad() { tone(190, .32, 'sawtooth', .09, 0, 60); tone(70, .3, 'sine', .22, 0, 35); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .28, 'triangle', .1, i * .09)); },
  lose() { [330, 262, 196, 131].forEach((f, i) => tone(f, .4, 'triangle', .1, i * .16)); },
};
