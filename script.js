/* ============================================================
   규칙
   1. 그림은 떠다녀요. 저마다 다른 속도로 움직이며 겹쳤다가 벗어나요. 초롱이는 식물에 앉아 함께 떠다녀요.
   2. 격자는 마우스를 따라 배열이 바뀌어요. 가까운 칸은 커지고 먼 칸은 작아져요. 그림이 지나가면 자리를 비켜요.
   3. 빨간 것은 전부 기호예요. 초롱이가 닿으면 켜지고, 기호의 모양대로 격자에 퍼져요.
   4. 작은 점선은 읽는 순서예요. 초롱이가 점선을 먹으며 기호에서 기호로, 다음 쪽으로 가요.
   ============================================================ */
const cv = document.querySelector("#c"), g = cv.getContext("2d");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mod = (a, n) => ((a % n) + n) % n;
const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;
// 같은 자리에는 늘 같은 값이 나오는 난수
const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

let W, H, D, C, NX, NY, PW, PH, STEP, LEN, TALL, K;   // 화면, 화소 배율, 한 칸, 한 쪽의 칸 수와 크기, 쪽 간격, 전체 길이, 세로 화면인가, 종이 1의 크기
let now = 0, cam = 0, tick = 0, seed = Math.random() * 1e6 | 0;

/* ---------- 그림 ---------- */
const IMG = {}, load = k => IMG[k] ||= Object.assign(new Image(), { src: `img/${k}.webp` }), ok = i => i.complete && i.naturalWidth;
const big = load("chorong-big"), mid = load("chorong"), small = load("chorong-s"), pieces = load("pieces"), faces = load("faces"), crumbs = load("crumbs");

// 초롱이 한 칸: 크기에 맞는 원본을 골라 늘 선명하게, 화소에 딱 맞춰서
function tile(n, x, y, s) {
  const px = s * D, im = px > 480 ? big : px > 84 ? mid : small, c = im === big ? 900 : im === mid ? 320 : 80, w = im === big ? 4 : 11;
  n = mod(n, im === big ? 8 : 110);
  if (ok(im)) g.drawImage(im, n % w * c, (n / w | 0) * c, c, c, Math.round(x * D) / D, Math.round(y * D) / D, s, s);
}

/* ---------- 쪽 짜기 ---------- */
const TINT = { bright: [161, 162, 165, 166, 168, 170, 181, 185, 186, 189, 190, 191], dark: [97, 99, 110], deep: [64, 65, 66, 67, 68, 69, 70, 74, 75] };   // 색연필 열매 낱알 번호
const CROSS = 62;

let plates = [];                                               // 떠다니는 통그림 전부 (쪽의 그림 + 정원)
const GREEN = new Set(["coral", "flower", "leaf", "vine", "shell", "bones", "crow", "crowall"]);
function bind() {
  plates = [];
  PAGES.forEach((p, i) => {
    p.i = i; p.ink = new Uint8Array(NX * NY); p.cover = new Int16Array(NX * NY).fill(-1); p.faces = []; p.solid = [];
    p.want = new Int16Array(NX * NY).fill(-1); p.show = new Int16Array(NX * NY).fill(0); p.size = new Float32Array(NX * NY);
    p.items.forEach((it, n) => {
      it.p = p; it.X = it.x * K; it.Y = it.y * K * p.fit; it.W = it.w * K; it.a = (it.turn || 0) * Math.PI * 2; it.seed = i * 20 + n;
      if (it.art) { plate(it); return; }
      const src = it.face ? FACES[it.face] : SETS[it.set], cut = it.face ? FACECUT : CUT, rows = { gold2: 7, gold4: 7, gold13: 7, red5: 6 }[it.face]; it.H = it.W * src.r;
      it.bits = src.p.map(([n, x, y, w], k) => ({ cut: cut[n], x: it.X + (x - .5) * it.W, y: it.Y + y * it.W - it.H / 2, w: w * it.W, h: w * it.W * cut[n][3] / cut[n][2], k, row: rows ? Math.round(y / src.r * rows - .5) : 0, brick: rows ? it.W / 9 : 0 }))
        .filter(b => it.part == null || (hash(b.k, 2) < .4 ? 0 : 1) === it.part);
      const swap = it.face || it.set === "gold7";                // 얼굴 격자는 디지털 초롱이와 자리를 바꿀 수 있어요
      it.bits.forEach(b => { if (swap) { b.f = p.faces.length; p.faces.push(b); stamp(p, b); } else p.solid.push(b); });
    });
  });
  GARDEN.forEach((it, n) => { const p = PAGES[it.on]; it.p = p; it.X = it.x * K; it.Y = it.y * K * p.fit; it.W = it.w * K; it.a = (it.turn || 0) * Math.PI * 2; it.seed = 500 + n; it.garden = true; plate(it); });
}
function plate(it) {
  const m = ART[it.art]; it.H = it.W * m.h / m.w; it.m = m; plates.push(it);
  it.riders = !GREEN.has(it.art) ? [] : Array.from({ length: Math.round(it.w / (it.garden ? 5 : 8)) }, (_, k) => {
    const r = { n: hash(it.seed, k, seed) * 110 | 0, s: C * [.75, .75, 1, 1, 1.35, 1.9][hash(it.seed, k, 3) * 6 | 0], front: hash(it.seed, k, 4) < .6, next: hash(it.seed, k, 6) * 9000 };
    r.to = branch(it); r.from = r.to; r.at = -9e9; return r;
  });
}
function branch(it) {                                          // 그림의 진한 곳에서 앉을 자리 찾기
  const m = it.m; for (let n = 0; n < 90; n++) { const c = Math.random() * m.m.length | 0; if (+m.m[c] > 2) return [((c % m.mw) + Math.random()) / m.mw - .5, ((c / m.mw | 0) + Math.random()) / m.mh - .5]; } return [0, 0];
}
function stamp(p, b) {                                         // 색연필 얼굴이 덮는 칸
  for (let j = Math.floor((b.y - b.h * .5) / C); j <= (b.y + b.h * .5) / C; j++) for (let i = Math.floor((b.x - b.w * .5) / C); i <= (b.x + b.w * .5) / C; i++) {
    if (i < 0 || j < 0 || i >= NX || j >= NY) continue;
    if (Math.abs((i + .5) * C - b.x) < b.w * .5 + C * .22 && Math.abs((j + .5) * C - b.y) < b.h * .5 + C * .22) p.cover[j * NX + i] = b.f;
  }
}

/* ---------- 떠다니기: 튕기지 않고 아주 천천히 미끄러져요 ---------- */
let arrive = CALM ? 1 : 0;                                      // 시작할 때 그림들이 사방에서 들어오는 정도 0 → 1
function drift() {
  for (const it of plates) {
    const d = off(it.p), z = it.z || 1, far = (it.move ?? (it.garden ? 4 : 2)) * K, t = CALM ? 0 : now / 1000, a = hash(it.seed, 1) * 6.283, slow = .22 + hash(it.seed, 2) * .16;
    const look = CALM ? 0 : (z - 1) * 9 + (it.garden ? 0 : .5), away = (1 - arrive) * (.9 + hash(it.seed, 9)) * Math.max(W, H), way = hash(it.seed, 8) * 6.283;
    let x = it.X + Math.sin(t * slow + a) * far - (lens.x / W - .5) * look * K + Math.cos(way) * away, y = it.Y + Math.cos(t * slow * .8 + a * 2) * far * .7 - (lens.y / H - .5) * look * K + Math.sin(way) * away;
    const go = d * z; TALL ? y += go : x += go;
    it.sx = mainX() + x; it.sy = mainY() + y;
    it.sa = it.a;                                              // 기울이지 않아요
    const reach = Math.hypot(it.W, it.H) / 2; it.on_ = it.sx > -reach && it.sx < W + reach && it.sy > -reach && it.sy < H + reach;
  }
}
function drawPlate(it) {
  if (!it.on_) return; const im = load(it.art); if (!ok(im)) return;
  const c = Math.cos(it.sa), s = Math.sin(it.sa), sit = front => { for (const r of it.riders) if (r.front === front) {
    if (now > r.next && !CALM) { r.from = r.to; r.to = branch(it); r.at = now; r.next = now + 5000 + Math.random() * 9000; }     // 다른 가지로 천천히 옮겨 앉기
    const t = clamp((now - r.at) / 2600, 0, 1), e = t * t * (3 - 2 * t), u = (r.from[0] + (r.to[0] - r.from[0]) * e) * it.W, v = (r.from[1] + (r.to[1] - r.from[1]) * e) * it.H;
    tile(r.n, it.sx + u * c - v * s - r.s / 2, it.sy + u * s + v * c - r.s / 2, r.s);
  } };
  sit(false);
  g.save(); g.translate(it.sx, it.sy); g.rotate(it.sa); g.drawImage(im, -it.W / 2, -it.H / 2, it.W, it.H); g.restore();
  if (it.eyes) eyes(it);
  sit(true);
}

/* ---------- 불규칙한 큰 열매와, 배경에 가끔 나타나는 자잘한 것들 ---------- */
let bigs = [], dust = [];
const TINY = { dot: [1, 2, 3, 4, 6, 7, 8, 10, 11, 12, 13, 15, 16, 17, 18, 20, 21, 22, 23, 24, 25], color: [32, 36, 37, 38, 40, 41, 42, 43], petal: [26, 27, 29, 33, 34, 35, 39, 45], ring: [28, 30, 50, 46, 31] };   // 식물 그림에서 잘라 온 조각 번호
function scatter() {
  bigs = []; dust = []; let n = 0; const r = () => hash(seed, ++n, 77), tall = TALL ? .72 : 1;
  PAGES.forEach((p, i) => {
    const many = Math.round([1, 2, 1, 3, 2][r() * 5 | 0] * BERRIES), mine = [];
    for (let t = 0; t < 40 && mine.length < many; t++) {
      const x = 4 + r() * 92, y = 5 + r() * 60; if (i === PAGES.length - 1 && Math.hypot(x - 50, y - 35) < 27 || mine.some(b => Math.hypot(b.x - x, b.y - y) < 20)) continue;
      const cut = BIG[r() * BIG.length | 0], bunch = cut[2] > 200, w = Math.min((bunch ? 78 + r() * 60 : 26 + r() ** 1.4 * 40) * tall, cut[2] / Math.min(D, 2));
      mine.push({ p, x, y, cut, w, h: w * cut[3] / cut[2], z: .94 + r() * .16, front: r() < .5, flip: r() < .5, a: r() * 6.283, on: false, seen: false });
    }
    bigs.push(...mine);
    for (let k = 0; k < Math.round(2.4 * SPRINKLE); k++) {     // 한 무리씩 생겼다가 사라져요
      const kind = ["dot", "dot", "color", "petal", "ring", "face"][r() * 6 | 0], X = r() * 100, Y = 6 + r() * 58, line = kind === "dot" && r() < .7, count = kind === "ring" ? 7 : kind === "petal" ? 13 : 18 + r() * 22 | 0, wide = 9 + r() * 15, late = r() * 40, hue = r() * 110 | 0;
      for (let c = 0; c < count; c++) {
        const cut = kind === "face" ? null : CRUMBS[TINY[kind][r() * TINY[kind].length | 0]], row = c % 3;
        const x = line ? X + (c / count - .5) * wide * 2.4 + r() : X + (r() + r() - 1) * wide, y = line ? Y + row * 1.5 + r() * .5 : Y + (r() + r() - 1) * wide * .6;
        const w = kind === "face" ? 11 + r() * 5 : Math.min(cut[2] / 2, kind === "ring" ? 14 + r() * 14 : 22) * (.75 + r() * .35);
        dust.push({ p, x, y, cut, w, h: cut ? w * cut[3] / cut[2] : w, n: hue + (r() * 16 | 0), late: late + c * .07, a: r() * 6.283 });
      }
    }
  });
}
function drawDust() {
  if (!ok(crumbs)) return; const t = CALM ? 8 : now / 1000;
  for (const d of dust) {
    const o = off(d.p) * .92; if (Math.abs(o) > (TALL ? H : W) * 1.1) continue;
    const k = clamp((Math.sin((t + 8 - d.late) / 40 * 6.283) + .25) * 2.6, 0, 1); if (k < .05 || arrive < 1) continue;       // 40초에 한 번씩 피었다 져요
    const x = mainX() + d.x * K + (TALL ? 0 : o) + Math.sin(t * .3 + d.a) * 5, y = mainY() + d.y * K * d.p.fit + (TALL ? o : 0) + Math.cos(t * .24 + d.a) * 4, w = d.w * k, h = d.h * k;
    d.cut ? g.drawImage(crumbs, ...d.cut, x - w / 2, y - h / 2, w, h) : tile(d.n, x - w / 2, y - w / 2, w);
  }
}
function drawBigs(front) {
  if (!ok(crumbs)) return; const t = CALM ? 0 : now / 1000;
  for (const b of bigs) {
    if (b.front !== front) continue; const o = off(b.p) * b.z, away = (1 - arrive) * H;
    b.sx = mainX() + b.x * K + (TALL ? 0 : o) + Math.sin(t * .21 + b.a) * 12; b.sy = mainY() + b.y * K * b.p.fit + (TALL ? o : 0) + Math.cos(t * .17 + b.a) * 9 - away;
    b.seen = b.sx > -90 && b.sx < W + 90 && b.sy > -90 && b.sy < H + 90; if (!b.seen) continue;
    g.save(); g.translate(b.sx, b.sy); if (b.flip) g.scale(-1, 1); g.drawImage(crumbs, ...b.cut, -b.w / 2, -b.h / 2, b.w, b.h); g.restore();
    if (b.on) { g.beginPath(); g.ellipse(b.sx, b.sy, b.w / 2 + 6, b.h / 2 + 6, 0, 0, 7); g.lineWidth = 1.5; g.strokeStyle = "#e0261c"; g.stroke(); }
  }
}
const bigAt = (x, y) => bigs.find(b => b.seen && b.p === pageNow() && Math.hypot((x - b.sx) / b.w, (y - b.sy) / b.h) < .52);
function ring(b) {                                             // 큰 열매: 이 쪽의 기호를 왼쪽부터 차례로 모두 켜거나 꺼요
  if (now - (b.rang || -9e9) < 900) return; b.rang = now; b.on = !b.on;
  for (const o of bigs) if (o.p === b.p) o.on = b.on;
  b.p.queue = b.p.groups.filter(a => a.on !== b.on); Sound.play("act", "big", [b.on, b.w, side(b.sx)], 200);
}

/* ---------- 마우스를 따라 바뀌는 격자 ---------- */
const lens = { x: 0, y: 0, on: 0 };
// 0~L 사이의 한 점을, m 근처는 넓고 먼 곳은 좁게 다시 놓아요. [새 위치, 커진 정도]
function bend(v, m, L, d) {
  if (d < .01 || v < 0 || v > L) return [v, 1];
  const side = v < m ? m : L - m; if (side < 1) return [v, 1];
  const t = Math.abs(v - m) / side, q = d * t + 1; return [m + Math.sign(v - m) * (d + 1) * t / q * side, (d + 1) / (q * q)];
}
function unbend(v, m, L, d) { const side = v < m ? m : L - m; if (d < .01 || side < 1 || v < 0 || v > L) return v; const t = Math.abs(v - m) / side; return m + Math.sign(v - m) * t / (d + 1 - d * t) * side; }
function aim(p) {                                              // 이 쪽의 격자가 지금 어떻게 휘어 있나
  const d = off(p); p.ox = mainX() + (TALL ? 0 : d); p.oy = mainY() + (TALL ? d : 0);
  p.mx = clamp(lens.x - p.ox, 0, PW); p.my = clamp(lens.y - p.oy, 0, PH);
  p.d = CALM ? 0 : 1.35 * lens.on * clamp(1.15 - Math.abs(d) / STEP, TALL ? .25 : 0, 1);
  p.dx = TALL && !CALM ? 1.35 * lens.on : p.d; p.dy = TALL || CALM ? p.d : 1.35 * lens.on;   // 쪽을 넘는 방향은 모두 같이 휘어야 점선이 이어져요
  const s = clamp((lens.x / W - .35) / .4, 0, 1); p.brick = CALM ? 0 : s * s * (3 - 2 * s) * lens.on;     // 왼쪽 바둑판 → 오른쪽 엇갈림
  p.cx = Array.from({ length: NX }, (_, i) => bend((i + .5) * C, p.mx, PW, p.dx)); p.cy = Array.from({ length: NY }, (_, j) => bend((j + .5) * C, p.my, PH, p.dy));
}
const bentX = (p, x) => bend(x, p.mx, PW, p.dx), bentY = (p, y) => bend(y, p.my, PH, p.dy);
const shift = (p, j) => (j % 2 ? .25 : -.25) * p.brick;

function look(p) {                                             // 떠다니는 그림이 지금 어느 칸 위에 있나
  p.ink.fill(0);
  for (const it of plates) {
    if (!it.on_) continue; const c = Math.cos(it.sa), s = Math.sin(it.sa), m = it.m, R2 = Math.hypot(it.W, it.H) / 2;
    for (let j = 0; j < NY; j++) { const y = p.oy + p.cy[j][0] - it.sy; if (Math.abs(y) > R2) continue;
      for (let i = 0; i < NX; i++) {
        const x = p.ox + p.cx[i][0] - it.sx, u = ((x * c + y * s) / it.W + .5) * m.mw, v = ((y * c - x * s) / it.H + .5) * m.mh;
        if (u >= 0 && v >= 0 && u < m.mw && v < m.mh) p.ink[j * NX + i] = Math.max(p.ink[j * NX + i], +m.m[(v | 0) * m.mw + (u | 0)]);
      } }
  }
  for (const b of p.solid) for (let j = Math.max(0, (b.y - b.h / 2) / C | 0); j <= Math.min(NY - 1, (b.y + b.h / 2) / C | 0); j++) for (let i = Math.max(0, (b.x - b.w / 2) / C | 0); i <= Math.min(NX - 1, (b.x + b.w / 2) / C | 0); i++) p.ink[j * NX + i] = Math.max(p.ink[j * NX + i], 5);
}

/* ---------- 빨간 기호 ---------- */
let route = [], stops = [];
// 붙어 있는 기호끼리 한 덩어리. 덩어리가 클수록 멀리 퍼져요
function gather(p) {
  const list = p.signs.map((s, k) => ({ form: s[0], x: s[1] * K, y: s[2] * K * p.fit, s: (s[0] === "o" ? p.dot : p.dot * (p.bare ? 1.5 : 1.9)) * K, cut: CUT[s[0] === "o" ? pickOf(TINT[s[3] || p.tint], k + p.i * 9) : CROSS] })).concat((p.mine || []).map(m => ({ ...m, x: (m.i + .5) * C, y: (m.j + .5) * C, s: (m.form === "o" ? 1.9 : 3.6) * K, cut: CUT[m.form === "o" ? pickOf(TINT.deep, m.i) : CROSS] })));
  list.forEach(m => m.s = Math.max(m.s, TALL ? 7 : 9));
  const left = new Set(list), groups = [];
  while (left.size) {
    const g0 = [left.values().next().value]; left.delete(g0[0]);
    for (const a of g0) for (const b of left) if (Math.hypot(a.x - b.x, a.y - b.y) < (a.s + b.s) * .56) { g0.push(b); left.delete(b); }
    const dots = g0.filter(m => m.form === "o"), x = g0.reduce((s, m) => s + m.x, 0) / g0.length, y = g0.reduce((s, m) => s + m.y, 0) / g0.length;
    groups.push({ marks: g0, x, y, i: x / C | 0, j: y / C | 0, reach: dots.length ? Math.min(8, 2 * dots.reduce((s, m) => s + (m.i == null ? 1 : 2), 0)) : 0,
      arms: g0.filter(m => m.form !== "o").map(m => ({ form: m.form, i: m.x / C | 0, j: m.y / C | 0 })), on: false, n: 0, hue: hash(seed, p.i, groups.length) * 110 | 0 });
  }
  const old = p.groups || []; p.groups = groups.sort((a, b) => a.x - b.x || a.y - b.y);
  for (const a of p.groups) { const o = old.find(o => Math.abs(o.x - a.x) < C * 1.2 && Math.abs(o.y - a.y) < C * 1.2); if (o) { a.on = o.on; a.n = o.n; a.hue = o.hue; } }
  for (const s of stops) if (s.p === p) s.gr = p.groups.reduce((a, b) => Math.hypot(a.x - s.gr.x, a.y - s.gr.y) <= Math.hypot(b.x - s.gr.x, b.y - s.gr.y) ? a : b);   // 읽는 순서도 새 덩어리에 이어 줘요
}
const pickOf = (a, k) => a[hash(k, 5) * a.length | 0];

// 켜진 기호가 지금까지 닿은 칸. 두 번 겹친 칸은 다시 비어요
function spread(p) {
  const hit = new Map(), put = (i, j, n) => {
    if (i < 1 || j < 1 || i >= NX - 1 || j >= NY - 1) return false;
    const k = j * NX + i, f = p.cover[k], key = f >= 0 ? "f" + f : k;
    return [k, key, n];
  };
  for (const gr of p.groups) {
    if (!gr.n) continue;
    const mine = new Map(), add = (i, j, n) => { const c = put(i, j, n); if (c && (p.cover[c[0]] >= 0 || p.ink[c[0]] < 3)) mine.set(c[1], n); return c; };
    for (let d = 2; d <= Math.min(gr.reach, gr.n); d += 2) for (let k = 0; k < d; k++) for (const [a, b] of [[d - k, k], [-k, d - k], [k - d, -k], [k, k - d]]) add(gr.i + a, gr.j + b, gr.hue + d * 4);
    for (const arm of gr.arms) for (const [a, b] of arm.form === "+" ? [[1, 0], [0, 1], [-1, 0], [0, -1]] : [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      let out = false;
      for (let k = 1; k <= gr.n; k++) {
        const c = put(arm.i + a * k, arm.j + b * k, 0); if (!c) break;
        const ink = p.ink[c[0]] > 3 && p.cover[c[0]] < 0; if (ink && out) break; if (!ink) out = true;   // 그림을 만나면 멈춰요
        if (k > 1 || p.cover[c[0]] >= 0) add(arm.i + a * k, arm.j + b * k, gr.hue + k * 3);
      }
    }
    for (const [k, n] of mine) hit.has(k) ? hit.delete(k) : hit.set(k, n);
  }
  p.swap = new Map(); p.fill = new Map();
  for (const [k, n] of hit) typeof k === "string" ? p.swap.set(+k.slice(1), n) : p.fill.set(k, n);
  p.want.fill(-1);
  const near = (i, j) => p.groups.some(gr => gr.marks.some(m => Math.abs(m.x - (i + .5) * C) < C * .8 && Math.abs(m.y - (j + .5) * C) < C * .8));
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, v = p.ink[k], lit = p.fill.get(k), h = hash(i, j, seed); if (p.cover[k] >= 0 || near(i, j)) continue;
    if (p.base === "mosaic") {                                 // 가득 찬 쪽에서는 기호가 줄을 비워요. 몇 명은 그림 위에 남아 겹쳐요
      const edge = Math.min(i, NX - 1 - i); if (lit == null && (v < 2 || (v < 7 && h < .1)) && h > (3 - edge) * .3) p.want[k] = mod(i * 3 + j * 5, 110);
    } else if (lit != null) p.want[k] = mod(lit, 110);
    else if (p.base === "edge" && v > 0 && v < 4 && h < .2) p.want[k] = mod(i * 3 + j * 5, 110);
  }
}
function touch(gr, p) { gr.on = !gr.on; gr.at = now; Sound.play("act", "sign", [gr.marks.map(m => m.form), gr.marks.length, gr.on, side(gr.marks[0].sx ?? W / 2)], 40); if (CALM) { gr.n = gr.on ? 40 : 0; spread(p); } }

/* ---------- 읽는 순서: 기호를 잇는 점선 ---------- */
function trace() {
  route = []; stops = []; const at = p => TALL ? [0, p.i * STEP] : [p.i * STEP, 0];
  for (const p of PAGES) {                                    // 쪽마다 서로 떨어진 큰 덩어리를 최대 8개
    const tour = []; for (const a of [...p.groups].sort((a, b) => b.marks.length + b.arms.length * 3 - a.marks.length - a.arms.length * 3)) if (tour.length < 8 && tour.every(b => Math.hypot(a.x - b.x, a.y - b.y) > PW * .1)) tour.push(a);
    tour.sort(TALL ? (a, b) => a.y - b.y : (a, b) => a.x - b.x).forEach(gr => { const [ox, oy] = at(p); stops.push({ x: ox + (gr.i + .5) * C, y: oy + (gr.j + .5) * C, gr, p }); });
  }
  const end = { ...stops[0], x: stops[0].x + (TALL ? 0 : LEN), y: stops[0].y + (TALL ? LEN : 0) };
  let len = 0;
  [...stops, end].forEach((b, k, all) => {                    // 꺾을 때는 늘 직각
    const a = all[k - 1]; if (!a) return void (b.s = 0);
    const turn = k % 2 ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
    for (const [u, v] of [[a, turn], [turn, b]]) { const l = Math.hypot(v.x - u.x, v.y - u.y), n = Math.round(l / (C / 3)); for (let i = 0; i < n; i++) route.push({ x: u.x + (v.x - u.x) * i / n, y: u.y + (v.y - u.y) * i / n, s: len + l * i / n, gone: 0 }); len += l; }
    b.s = len;
  });
  route.len = len;
}

/* ---------- 화면에서의 위치 ---------- */
const wrap = v => mod(v + LEN / 2, LEN) - LEN / 2;
const mainX = () => (W - PW) / 2, mainY = () => (H - PH) / 2;
const place = (x, y, c = cam) => TALL ? [mainX() + x, mainY() + wrap(y - c - PH / 2) + PH / 2] : [mainX() + wrap(x - c - PW / 2) + PW / 2, mainY() + y];
const off = p => wrap(p.i * STEP - cam);                       // 이 쪽이 가운데에서 떨어진 거리
const seen = p => Math.abs(off(p)) < (TALL ? H / 2 + PH * .75 : W / 2 + PW * .75);
const pageNow = () => PAGES[mod(Math.round(cam / STEP), PAGES.length)];

/* ---------- 색연필 조각: 쪽이 가까워지면 흩어졌다가 모여요 ---------- */
const loose = p => { const k = clamp(Math.abs(off(p)) / STEP, 0, 1); return CALM ? 0 : (k * k * (TALL ? 3 : 11) + (1 - arrive) * 60) * K; };
function bits(p, it) {
  const im = it.face ? faces : pieces, far = loose(p); if (!ok(im)) return;
  for (const b of it.bits) {
    const [x, kx] = bentX(p, b.x), [y, ky] = bentY(p, b.y), k = b.f == null ? 1 : Math.sqrt(kx * ky), w = b.w * k, h = b.h * k, a = hash(b.k, it.seed) * 6.283;
    const X = p.ox + (b.f == null ? b.x : x + shift(p, b.row) * b.brick * kx * 2) + Math.cos(a) * far, Y = p.oy + (b.f == null ? b.y : y) + Math.sin(a) * far, n = b.f == null ? null : p.swap?.get(b.f);
    b.hx = X; b.hy = Y; b.hw = w;
    if (n != null) { const s = Math.max(w, h) * 1.04; tile(n, X - s / 2, Y - s / 2, s); }                 // 자리 바꾸기
    else g.drawImage(im, ...b.cut, X - w / 2, Y - h / 2, w, h);
  }
}

/* ---------- 디지털 격자: 그림이 다가오면 작아지며 비키고, 지나가면 다시 자라요 ---------- */
function digital(p, front) {
  for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) {
    if ((p.ink[k] > 1) !== front) continue;
    const s = p.size[k]; if (s < .03) continue;
    const [x, kx] = p.cx[i], [y, ky] = p.cy[j], z = C * Math.sqrt(kx * ky) * s;
    tile(p.show[k], p.ox + x + shift(p, j) * C * kx * 2 - z / 2, p.oy + y - z / 2, z);
  }
}
function grow(p, dt) {
  const q = 1 - Math.exp(-dt * 9);
  for (let k = 0; k < p.size.length; k++) { const n = p.want[k]; if (n >= 0 && p.size[k] < .3) p.show[k] = n; const to = n >= 0 && p.show[k] === n ? 1 : 0; p.size[k] += (to - p.size[k]) * q; }
}
function marks(p) {
  const far = loose(p) * .7;
  for (const gr of p.groups) for (const m of gr.marks) {
    const a = hash(m.x, m.y) * 6.283, x = m.sx = p.ox + bentX(p, m.x)[0] + Math.cos(a) * far, y = m.sy = p.oy + bentY(p, m.y)[0] + Math.sin(a) * far, h = m.s * m.cut[3] / m.cut[2];
    if (m.form === "x") { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.drawImage(pieces, ...m.cut, -m.s / 2, -h / 2, m.s, h); g.restore(); }
    else g.drawImage(pieces, ...m.cut, x - m.s / 2, y - h / 2, m.s, h);
    let r = m.s / 2;
    if (m.form !== "o") { if (p.bare && m.i == null) continue; const c = CUT[pickOf(TINT.deep, m.x)], w = m.s * .5; g.drawImage(pieces, ...c, x - w / 2, y - w * c[3] / c[2] / 2, w, w * c[3] / c[2]); r = w / 2; }
    if (gr.on) { g.beginPath(); g.arc(x, y, r + Math.max(1.8, r * .3), 0, 7); g.lineWidth = TALL ? 1 : 1.5; g.strokeStyle = "#e0261c"; g.stroke(); }   // 켜진 점에는 테두리
  }
}
function spot(q) {                                             // 점선도 격자와 같이 휘어요
  const v = mod(TALL ? q.y : q.x, LEN), p = PAGES[v / STEP | 0], [x, y] = TALL ? [q.x, v % STEP] : [v % STEP, q.y];
  return p.ox == null || !seen(p) ? place(q.x, q.y) : [p.ox + bentX(p, x)[0], p.oy + bentY(p, y)[0]];
}
function dotted() {
  g.fillStyle = "#d8281e"; const r = TALL ? 1.5 : 2;
  for (const q of route) { if (q.gone > now) continue; const [x, y] = spot(q); if (x < -9 || y < -9 || x > W + 9 || y > H + 9) continue; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
}

/* ---------- 넘어가기: 놓으면 가까운 쪽에 딱 맞춰 서요 ---------- */
let move = null, wheelAt = 0, base = 0;
function slide(to, ms = 900) { const by = wrap(to * STEP - cam); if (Math.abs(by) > STEP * .3) Sound.play("act", "swish", [Math.sign(by)], 300); move = { from: cam, by: wrap(to * STEP - cam), at: now, ms: CALM ? 1 : ms }; }
function settle() {
  const here = cam / STEP, d = wrap(cam - base) / STEP;
  slide(Math.abs(d) > .1 ? (d > 0 ? Math.ceil(here - .1) : Math.floor(here + .1)) : Math.round(here), 520);
}
function travel() {
  if (move) { const t = clamp((now - move.at) / move.ms, 0, 1), e = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2; cam = mod(move.from + move.by * e, LEN); if (t === 1) { move = null; base = cam; } }
  else if (wheelAt && now - wheelAt > 130 && !cur.drag) { wheelAt = 0; settle(); }
  for (const p of PAGES) { const s = seen(p); if (p.was && !s) { p.queue = null; for (const b of bigs) if (b.p === p) b.on = false; p.groups.forEach(a => { a.on = false; a.n = 0; a.hue = Math.random() * 110 | 0; }); p.mine = []; gather(p); spread(p); } p.was = s; if (Math.abs(off(p)) < STEP * 2.6) plates.forEach(i => i.p === p && load(i.art)); }
}

/* ---------- 초롱이 무리 ---------- */
const cur = { x: 0, y: 0, used: -9e9, drag: null, moved: 0, s: 0, on: null }, S = SWARM_SIZE; let herd = [], beat = 0, wait = 0, idleWas = false;
const RING = []; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) RING.push([i, j, Math.hypot(i, j) + hash(i, j) * 1.6]); RING.sort((a, b) => a[2] - b[2]);
const idle = () => now - cur.used > REST && !cur.drag && !CALM;

function read(dt) {                                            // 혼자 있을 때: 점선을 따라가며 기호를 켜요
  if (!idle()) return void (idleWas = false);
  if (intro || arrive < 1 || move && !idleWas) return;
  if (!idleWas) {                                              // 지금 쪽에서 아직 안 켠 기호부터 이어 읽기
    idleWas = true; const p = pageNow(), next = stops.find(s => s.p === p && !s.gr.on) || stops.find(s => s.p === p); cur.s = next.s - C; wait = 0;
  }
  if (now < wait || move) return;
  const from = cur.s; cur.s += C * 11 * dt;
  for (const s of stops) if (s.s > from && s.s <= cur.s) {
    if (!s.gr.on) touch(s.gr, s.p); cur.s = s.s; wait = now + 520; break;
  }
  if (cur.s >= route.len) cur.s -= route.len;
  const last = stops.filter(s => s.p === pageNow()).at(-1);
  if (cur.s > last.s && from <= last.s && last.s) wait = now + 1500;     // 다 읽은 쪽은 잠깐 바라봐요
  const q = route[Math.max(0, bisect(mod(cur.s, route.len)))], i = q && Math.floor(mod(TALL ? q.y : q.x, LEN) / STEP);
  if (i !== undefined && i !== pageNow().i) slide(i, 1300);     // 점선이 다음 쪽으로 넘어가면 종이도 따라가요
}
function bisect(s) { let a = 0, b = route.length - 1; while (a < b) { const m = a + b + 1 >> 1; route[m].s <= s ? a = m : b = m - 1; } return a; }

function swarm() {
  if (idle() && idleWas) { const q = route[bisect(mod(cur.s, route.len))];[cur.x, cur.y] = spot(q); }
  const cx = Math.round(cur.x / S), cy = Math.round(cur.y / S), open = !cur.drag && mod(now, 5200) > 3800 ? 3 : 1;   // 모였다가, 세 칸 간격으로 흩어졌다가
  herd.forEach((h, k) => {
    const dx = cx + RING[k][0] * open - h.x, dy = cy + RING[k][1] * open - h.y;
    if (k && hash(k, beat) < .25) return;                      // 가끔 한 박자 쉬어서 줄이 늘어져요
    h.x += Math.sign(dx) * Math.ceil(Math.abs(dx) / (k ? 3 : 1)); h.y += Math.sign(dy) * Math.ceil(Math.abs(dy) / (k ? 3 : 1));
  });
  for (const q of route) if (q.gone < now) { const [x, y] = spot(q); if (Math.abs(x - cur.x) + Math.abs(y - cur.y) < S * 1.4) { q.gone = now + 9000; Sound.play("act", "bite", [side(x)], 75); } }
  if (beat % 16 === 0) herd.forEach((h, k) => { if (!k || hash(k, beat, 4) < .3) h.n = Math.random() * 110 | 0; });   // 커서는 계속 다른 초롱이로
}
function hover() {                                             // 손으로 기호를 스치면 켜져요
  if (idle() || cur.used < 0 || cur.touch || move) return;
  const big = bigAt(cur.x, cur.y); if (big) { if (cur.big !== big) ring(big); cur.big = big; return; } cur.big = null;
  let on = null; const p = pageNow();
  for (const gr of p.groups) for (const m of gr.marks) if (Math.hypot(m.sx - cur.x, m.sy - cur.y) < m.s * .5 + 5) on = gr;
  if (on && on !== cur.on) touch(on, p); cur.on = on;
}

/* ---------- 건드리면 소리 나기: 커서 밑에 있는 가장 위의 캐릭터를 찾아요 ---------- */
const side = x => clamp(x / W * 2 - 1, -1, 1) * .8;             // 화면 왼쪽은 왼쪽에서, 오른쪽은 오른쪽에서 들려요
let held = null, heldAt = 0, hx = 0, hy = 0;
function onPlate(it, x, y) {
  if (!it.on_) return null; const c = Math.cos(it.sa), s = Math.sin(it.sa), dx = x - it.sx, dy = y - it.sy, u = dx * c + dy * s, v = dy * c - dx * s;
  for (const r of it.riders) if (now - r.at > 2600 && Math.hypot(r.to[0] * it.W - u, r.to[1] * it.H - v) < r.s * .45) return ["chorong", "r" + it.seed + r.n, r.n];
  const i = (u / it.W + .5) * it.m.mw | 0, j = (v / it.H + .5) * it.m.mh | 0;
  return Math.abs(u) < it.W / 2 && Math.abs(v) < it.H / 2 && (+it.m.m[j * it.m.mw + i] > 1 || !GREEN.has(it.art)) ? [it.art, "p" + it.seed, 0] : null;
}
function under(x, y) {
  let hit; const p = pageNow(); if (p.ox == null) return null;
  for (const it of plates) if (it.garden && it.z >= 1 && (hit = onPlate(it, x, y))) return hit;
  for (const it of [...p.items].reverse()) {
    if (it.art) { if (hit = onPlate(it, x, y)) return hit; continue; }
    for (const b of it.bits) if (b.hx != null && Math.abs(b.hx - x) < b.hw / 2 && Math.abs(b.hy - y) < b.hw * .4) {
      const n = b.f == null ? null : p.swap?.get(b.f); if (n != null) return ["chorong", "f" + b.f, mod(n, 110)];
      return [it.face || it.set === "gold7" ? "face" : it.set.startsWith("line") ? "line" : it.set, it.seed + "b" + b.k, b.k, it.face];
    }
  }
  const i = unbend(x - p.ox, p.mx, PW, p.dx) / C | 0, j = unbend(y - p.oy, p.my, PH, p.dy) / C | 0, k = j * NX + i;
  if (i >= 0 && j >= 0 && i < NX && j < NY && p.size[k] > .4) return ["chorong", "c" + k, p.show[k]];
  for (const it of plates) if (it.garden && it.z < 1 && (hit = onPlate(it, x, y))) return hit;
  return null;
}
function feel() {
  if (!Sound.running || intro || move) return; const hit = under(cur.x, cur.y), far = Math.hypot(cur.x - hx, cur.y - hy);
  if (!hit) return void (held = null);
  if (hit[1] === held && !(now - heldAt > 420 && far > 90)) return;                 // 같은 캐릭터는 한참 쓰다듬어야 다시 소리 내요
  held = hit[1]; heldAt = now; hx = cur.x; hy = cur.y;
  Sound.play("cry", hit[0], hit[0] === "face" ? [hit[2], side(cur.x), hit[3]] : [hit[2], side(cur.x)], hit[0] === "chorong" ? 85 : hit[0] === "face" ? 100 : 320);
}
function listen() {                                            // 지금 화면에 무엇이 보이는지 배경음에게 알려줘요
  const near = plates.filter(i => i.on_), has = (...k) => near.some(i => k.includes(i.art)) ? 1 : 0, p = pageNow();
  Sound.look({ page: p.i, plants: near.filter(i => GREEN.has(i.art)).length, crow: has("crow", "crowall"), shell: has("shell"), grid: p.base === "mosaic" || p.items.some(i => i.face) ? 1 : 0, friends: near.filter(i => /line|mother|eyes|two/.test(i.art)).length ? 1 : 0 });
}

/* ---------- 시작 ---------- */
let intro = CALM ? null : { at: 0, first: Math.random() * 8 | 0 }, since = 0;
const BEATS = [900, 520, 460, 420, 380, 340], lattice = () => ({ x0: mod(mainX(), C) - C, y0: mod(mainY(), C) - C, nx: Math.ceil(W / C) + 2, ny: Math.ceil(H / C) + 2 });
function sheetOf(s, skip) {                                     // 화면을 가득 채운 격자. 첫 쪽의 격자와 칸이 딱 맞아요
  const { x0, y0, nx, ny } = lattice(), a = Math.round((mainX() - x0) / C), b = Math.round((mainY() - y0) / C);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const u = i - a, v = j - b; if (skip && u >= 0 && v >= 0 && u < NX && v < NY) continue; tile(u * 3 + v * 5, x0 + (i + .5 - s / 2) * C, y0 + (j + .5 - s / 2) * C, C * s); }
}
function opening() {                                           // 한 명 → 쪼개지고 → 또 쪼개져서 → 격자가 돼요
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  if (![big, mid, small, pieces, faces].every(i => i.complete)) return;                          // 그림이 다 올 때까지 흰 종이. 못 찾은 그림은 건너뛰어요
  intro.at ||= now;
  let t = now - intro.at, l = 0; while (l < BEATS.length && t > BEATS[l]) t -= BEATS[l++];
  if (l === BEATS.length) { if (!load("crow").complete) l--; else { intro = null; since = now; const p = PAGES[0]; for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) { p.show[k] = mod(i * 3 + j * 5, 110); p.size[k] = 1; } cur.used = Math.max(cur.used, now - REST + 3200); return; } }
  if (!l) { const s = Math.min(W, H) * .82; return tile(intro.first, (W - s) / 2, (H - s) / 2, s); }
  if (l === 5) return sheetOf(1);
  const s = H / 2 ** l, n = Math.ceil(W / s / 2);
  for (let j = 0; j < 2 ** l; j++) for (let i = -n; i < n; i++) tile(s * D > 480 ? i + n + j * 3 + intro.first + 1 : i * 3 * 2 ** (4 - l) + j * 5 * 2 ** (4 - l) + intro.first * 13, W / 2 + i * s, j * s, s);
}

/* ---------- 두 눈: 다가가면 세 단계로 열려요 ---------- */
const EYES = [{ x: .283, y: .383, o: 0 }, { x: .679, y: .378, o: 0 }], doors = [...document.querySelectorAll(".eye")];
doors.forEach((a, i) => {
  const s = SITES[a.dataset.site]; a.href = s.url; a.target = "_blank"; a.rel = "noopener"; a.draggable = false; a.setAttribute("aria-label", s.name + "의 사이트로 들어가기");
  a.addEventListener("click", e => { if (cur.moved > 6) e.preventDefault(); });                   // 끌다가 놓은 건 클릭이 아니에요
  a.addEventListener("focus", () => { if (a.matches(":focus-visible")) { cur.used = now; slide(PAGES.length - 1); } });
});
function eyes(it) {
  EYES.forEach((e, i) => {
    const x = it.sx + (e.x - .5) * it.W, y = it.sy + (e.y - .5) * it.H, R = it.W * .078, r = R * (.8 + .42 * e.o), hit = Math.max(R * 1.25, 24), a = doors[i];
    e.want = document.activeElement === a || (!idle() && Math.hypot(cur.x - x, cur.y - y) < R * 2.6) ? 3 : 0; e.seen = true;
    a.style.cssText = `visibility:visible;width:${hit * 2}px;height:${hit * 2.4}px;transform:translate(${x - hit}px,${y - hit * 1.2}px)`;
    g.save(); g.beginPath(); g.ellipse(x, y, r * .92, r * 1.2, 0, 0, 7); g.fillStyle = "#fff"; g.fill(); g.clip();
    if (!i) { const s = R * .5; for (let q = -4; q < 4; q++) for (let p = -4; p < 4; p++) tile(p * 3 + q * 5 + (tick >> 3), x + p * s, y + q * s, s); }
    else { const w = R * 5, im = load("crow"); if (ok(im)) g.drawImage(im, x - w * .5, y - w * .36, w, w * ART.crow.h / ART.crow.w); }
    g.restore(); g.beginPath(); g.ellipse(x, y, r * .92, r * 1.2, 0, 0, 7); g.lineWidth = Math.max(1.5, R * .07); g.strokeStyle = "#3f4a1c"; g.stroke();
  });
}

/* ---------- 매 프레임 ---------- */
let fast = 0, slow = 0;
function frame(t) {
  const dt = clamp(t - now, 1, 50) / 1000; now = t;
  travel(); read(dt);
  if (t - fast > 48) { fast = t; beat++; swarm(); hover(); feel(); if (beat % 12 === 0) listen(); }
  if (t - slow > 60) {                                         // 한 박자에 한 칸씩 퍼져요
    slow = t; tick++; EYES.forEach(e => { if (tick % 2) e.o += Math.sign((e.want || 0) - e.o); });
    for (const p of PAGES) if (seen(p)) { let go = false; const next = p.queue?.shift(); if (next && p.groups.includes(next)) touch(next, p); for (const a of p.groups) if (a.on ? a.n < 40 : a.n) { a.n = a.on ? a.n + 1 : Math.max(0, a.n - 2); go = true; if (a.on && a.n < (a.arms.length ? 16 : a.reach + 1)) Sound.play("act", "step", [a.n, a.hue, side(a.marks[0].sx ?? W / 2)], 55); } if (go || tick % 2 === 0) { look(p); spread(p); } }
  }
  if (!intro && arrive < 1) { const u = clamp((now - since) / 2600, 0, 1); arrive = u === 1 ? 1 : 1 - (1 - u) ** 3; }
  const ease = 1 - Math.exp(-dt * 5); lens.x += (cur.x - lens.x) * ease; lens.y += (cur.y - lens.y) * ease; lens.on += ((arrive === 1 ? 1 : 0) - lens.on) * ease * .5;
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  EYES.forEach(e => e.seen = false);
  const view = PAGES.filter(seen), back = plates.filter(i => i.garden && i.z < 1), fore = plates.filter(i => i.garden && i.z >= 1);
  if (intro) opening();
  else if (ok(pieces)) {
    view.forEach(aim); drift(); view.forEach(p => grow(p, dt));
    if (arrive < 1) sheetOf(clamp(1 - (now - since) / 700, 0, 1), true);
    drawDust();                                                // 0층: 자잘한 것들
    dotted();
    back.forEach(drawPlate);                                   // 1층: 뒤쪽 정원
    view.forEach(p => digital(p, false));                      // 2층: 격자
    for (const p of view) for (const it of p.items) it.art ? drawPlate(it) : bits(p, it);   // 3층: 쪽의 그림
    view.forEach(p => digital(p, true));                       // 4층: 그림 위에 남은 초롱이
    drawBigs(false);
    fore.forEach(drawPlate);                                   // 5층: 앞쪽 정원
    drawBigs(true);
    view.forEach(marks);                                       // 6층: 빨간 기호
    for (let k = herd.length; k--;) tile(herd[k].n, k ? herd[k].x * S - S / 2 : cur.x - S / 2, k ? herd[k].y * S - S / 2 : cur.y - S / 2, S);
  }
  EYES.forEach((e, i) => { if (!e.seen) { doors[i].style.visibility = "hidden"; e.want = 0; } });
  requestAnimationFrame(frame);
}

/* ---------- 손: 끌거나 스크롤하면 넘어가고, 빈 칸을 누르면 기호가 생겨요 (점 → 십자 → 가위) ---------- */
const FORMS = ["o", "+", "x"]; let turn = 0;
function plant(x, y) {
  if (intro || arrive < 1 || move) return;
  const big = bigAt(x, y); if (big) { if (cur.big !== big || cur.touch) ring(big); return; }
  const p = pageNow(), px = unbend(x - p.ox, p.mx, PW, p.dx), py = unbend(y - p.oy, p.my, PH, p.dy);   // 휘어진 격자에서 누른 칸 찾기
  const near = p.groups.find(a => a.marks.some(m => Math.hypot(m.sx - x, m.sy - y) < m.s * .5 + 7));
  if (near) { if (cur.on !== near || cur.touch) touch(near, p); return; }
  const i = px / C | 0, j = py / C | 0; if (px < 0 || py < 0 || i >= NX || j >= NY) return;
  (p.mine ||= []).push({ form: FORMS[turn++ % 3], i, j }); if (p.mine.length > 9) p.mine.shift();
  gather(p); const made = p.groups.find(a => a.marks.some(m => Math.abs(m.x - (i + .5) * C) < 1 && Math.abs(m.y - (j + .5) * C) < 1));
  if (made) { made.on = false; made.n = 0; touch(made, p); cur.on = made; } spread(p);
}
addEventListener("wheel", e => { e.preventDefault(); if (intro) return; if (move) { if (move.ms > 600 || now - move.at < 260) return; move = null; } if (!wheelAt) base = cam; cam = mod(cam + clamp((e.deltaY + e.deltaX) * (e.deltaMode ? 30 : 1), -160, 160), LEN); wheelAt = now; cur.used = now; }, { passive: false });
addEventListener("pointermove", e => {
  cur.touch = e.pointerType !== "mouse"; document.body.classList.toggle("cursor-on", !cur.touch && !CALM);
  if (cur.drag) { const d = TALL ? cur.drag.y - e.clientY : cur.drag.x - e.clientX; cur.moved += Math.abs(d); if (cur.moved > 6) { move = null; cam = mod(cam + d, LEN); } cur.drag = { x: e.clientX, y: e.clientY }; }
  cur.x = e.clientX; cur.y = e.clientY; cur.used = now;
});
addEventListener("pointerdown", e => { cur.touch = e.pointerType !== "mouse"; cur.x = e.clientX; cur.y = e.clientY; cur.used = now; cur.drag = { x: e.clientX, y: e.clientY }; cur.moved = 0; base = move ? base : cam; });
addEventListener("pointerup", e => { if (!cur.drag) return; cur.drag = null; if (cur.moved > 6) settle(); else if (!e.target.closest(".eye, #sound")) { held = null; plant(e.clientX, e.clientY); } });
addEventListener("pointercancel", () => { cur.drag = null; settle(); });
addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d && !intro) { cur.used = now; slide(Math.round(cam / STEP) + d); } if (e.key === " ") { e.preventDefault(); plant(cur.x, cur.y); } });

function resize() {
  const at = Math.round(cam / (STEP || 1));
  D = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; TALL = W / H < 1.1;
  if (TALL) { NX = W < 600 ? 22 : 34; C = W / NX; NY = Math.round(NX * .706); } else { NX = 34; NY = 24; C = Math.min(H / NY, W / NX * 1.12); }
  PW = NX * C; PH = NY * C; K = PW / 100; STEP = TALL ? PH : PW; LEN = STEP * PAGES.length;
  PAGES.forEach(p => { p.fit = PH / K / 70.6; });
  cv.width = W * D; cv.height = H * D; g.setTransform(D, 0, 0, D, 0, 0); g.imageSmoothingQuality = "high";
  bind(); PAGES.forEach(p => { p.mine = []; p.groups = null; stops = []; aim(p); gather(p); spread(p); }); trace(); scatter();
  move = null; cam = base = mod(at * STEP, LEN); idleWas = false;
}
addEventListener("resize", resize);

resize(); lens.x = cur.x = W / 2; lens.y = cur.y = H / 2;
herd = Array.from({ length: SWARM }, (_, k) => ({ x: Math.round(W / 2 / S) + RING[k][0], y: Math.round(H / 2 / S) + RING[k][1], n: Math.random() * 110 | 0 }));
requestAnimationFrame(frame);
