/* ============================================================
   소리. 음원 파일 없이 모두 여기서 만들어요.
   숫자로 층마다 크기를 조절해요 (0 이면 끔, 1 이 기본)
   ============================================================ */
const MIX = {
  all:    1,     // 전체
  water:  1,     // 배경 1: 낮게 일렁이는 물속
  bubble: 1,     // 배경 2: 뽀글뽀글
  mumble: 1,     // 배경 3: 멀리서 웅얼거리는 목소리
  toy:    1,     // 배경 4: 음이 조금 틀어진 태엽 상자
  sea:    1,     // 배경 5: 소라 속 바다
  touch:  1,     // 캐릭터를 건드릴 때
  sign:   1,     // 빨간 기호가 켜지고 퍼질 때
};

const Sound = (() => {
  const R = (a, b) => a + Math.random() * (b - a), one = a => a[Math.random() * a.length | 0];
  const SCALE = [0, 2, 4, 7, 9], ROOTS = [0, 3, -2, 5, 0, -4, 2, 5, 3, -5, -2];      // 쪽마다 바탕음이 달라요
  const VOWEL = { a: [800, 1250], e: [480, 2000], i: [310, 2300], o: [470, 880], u: [330, 720], m: [260, 900] };

  function make(ac) {
    const now = () => ac.currentTime;
    let root = 0;
    const note = (k, oct = 0) => { while (k > 14) k -= 5; return 220 * 2 ** ((SCALE[((k % 5) + 5) % 5] + Math.floor(k / 5) * 12 + root) / 12 + oct); };

    /* --- 나가는 길: 모든 소리 → 날카로운 끝 깎기 → 너무 커지지 않게 누르기 --- */
    const amp = (v, to) => { const n = ac.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -16; lim.knee.value = 14; lim.ratio.value = 8; lim.attack.value = .004; lim.release.value = .22;
    const out = amp(0, ac.destination); lim.connect(out);
    const soft = ac.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 5200; soft.Q.value = .4; soft.connect(lim);
    const room = ac.createConvolver(), len = ac.sampleRate * 2.2 | 0, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < len; i++) { l += (Math.random() * 2 - 1 - l) * .35; d[i] = l * (1 - i / len) ** 3.2; } }
    room.buffer = ir; room.connect(amp(.9, soft));
    const echo = ac.createDelay(1), back = amp(.36); echo.delayTime.value = .27; echo.connect(back); back.connect(echo); echo.connect(amp(.5, soft));
    const bus = {}; for (const k of ["water", "bubble", "mumble", "toy", "sea", "touch", "sign"]) { bus[k] = amp(MIX[k] * ({ water: .42, bubble: 1.5, touch: 1.6, sign: 1.25, toy: 1.5, mumble: 1.6 }[k] || 1), soft); bus[k].connect(amp({ touch: .28, sign: .4, bubble: .5, mumble: .9, toy: .8, water: .1, sea: .2 }[k], room)); }
    bus.bubble.connect(amp(.35, echo)); bus.toy.connect(amp(.4, echo));
    const hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

    /* --- 재료 세 가지: 음, 바람, 목소리 --- */
    const shape = (t, d, v, a) => { const n = ac.createGain(); n.gain.setValueAtTime(0, t); n.gain.linearRampToValueAtTime(v, t + a); n.gain.setTargetAtTime(0, t + a, Math.max(.01, (d - a) / 4)); return n; };
    const side = (pan, to) => { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(to); return p; };
    function tone(to, { f, f2 = f, d = .2, v = .2, type = "sine", a = .006, pan = 0, t = 0, wob = 0 }) {
      t += now(); const o = ac.createOscillator(), n = shape(t, d, v, a); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d * .8);
      if (wob) { const l = ac.createOscillator(), g = amp(f * wob, o.frequency); l.frequency.value = R(5, 9); l.connect(g); l.start(t); l.stop(t + d * 1.6); }
      o.connect(n); n.connect(side(pan, to)); o.start(t); o.stop(t + d * 1.6 + .05);
    }
    function wind(to, { f, f2 = f, q = 1, d = .2, v = .2, type = "bandpass", a = .01, pan = 0, t = 0 }) {
      t += now(); const s = ac.createBufferSource(), b = ac.createBiquadFilter(), n = shape(t, d, v, a); s.buffer = hiss; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d);
      s.connect(b); b.connect(n); n.connect(side(pan, to)); s.start(t, Math.random()); s.stop(t + d * 1.6 + .05);
    }
    // 입 모양이 say[0] 에서 say[1] 로 바뀌는 목소리. small 이 클수록 머리가 작은 아이 목소리
    function voice(to, { f, f2 = f, say = "oa", d = .3, v = .2, a = .03, small = 1.4, pan = 0, t = 0, wob = .012 }) {
      t += now(); const o = ac.createOscillator(), n = shape(t, d, v * 2.4, a), p = side(pan, to), l = ac.createOscillator(); o.type = "sawtooth";
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d * .8); l.frequency.value = R(5, 7.5); l.connect(amp(f * wob, o.frequency));
      const dull = ac.createBiquadFilter(); dull.type = "lowpass"; dull.frequency.value = 2600; o.connect(dull);
      [0, 1].forEach(k => { const b = ac.createBiquadFilter(), from = VOWEL[say[0]][k] * small, till = VOWEL[say.at(-1)][k] * small; b.type = "bandpass"; b.Q.value = k ? 9 : 6; b.frequency.setValueAtTime(from, t); b.frequency.linearRampToValueAtTime(till, t + d * .6); dull.connect(b); b.connect(amp(k ? .5 : 1, n)); });
      dull.connect(amp(.06, n)); n.connect(p); o.start(t); l.start(t); o.stop(t + d * 1.6 + .05); l.stop(t + d * 1.6 + .05);
    }
    const blip = (to, o = {}) => { const f = o.f || R(260, 900), d = o.d || R(.05, .13); tone(to, { f, f2: f * R(1.7, 2.8), d, v: (o.v || .16) * R(.5, 1), a: .008, pan: o.pan ?? R(-.9, .9), t: o.t || 0 }); };   // 물방울 하나

    /* --- 캐릭터마다의 목소리 --- */
    const T = bus.touch, small = {
      line10: ["mo", 0, 1.1], line12: ["ua", 2, 1.2], line14: ["ie", 5, 1.5], line15: ["oi", 4, 1.35], line16: ["ea", 3, 1.25], line17: ["io", 6, 1.45], line18: ["ue", 1, 1.3],
    };
    const cry = {
      // 디지털 초롱이: 110명이 저마다 음이 달라요. 네 가지 말버릇
      chorong(n, pan, v = 1) {
        const f = note(n % 10, 1), g = v * (n % 4 ? .17 : .27);
        [() => voice(T, { f, f2: f * 1.35, say: one(["oi", "ui"]), d: .16, v: g, small: 1.7, pan, a: .012 }),
         () => { tone(T, { f, f2: f * 1.9, d: .1, v: g, pan }); tone(T, { f: f * 1.5, f2: f * 2.4, d: .08, v: g * .6, pan, t: .07 }); },
         () => { voice(T, { f: f * 1.2, say: "ie", d: .1, v: g, small: 1.7, pan, a: .01 }); voice(T, { f, f2: f * .85, say: "o", d: .16, v: g, small: 1.6, pan, t: .11, a: .01 }); },
         () => { tone(T, { f: f * 1.6, f2: f * .8, d: .13, v: g, type: "triangle", pan }); blip(T, { t: .09, pan, v: g }); }][n % 4]();
      },
      // 색연필 초롱이: 종이에 사각, 하고 코로 "음"
      face(k, pan, tint) {
        const f = note(k % 9, tint === "red5" ? -1 : 0); wind(T, { f: 3200, f2: 2100, q: 1.2, d: .07, v: .05, pan });
        voice(T, { f, f2: f * R(.9, 1.15), say: one(["mu", "mo", "um"]), d: .24, v: .3, small: 1.25, pan });
      },
      frame(k, pan) { tone(T, { f: 180 + k * 6, d: .07, v: .14, type: "triangle", pan }); voice(T, { f: note(k % 7), say: "eo", d: .18, v: .15, small: 1.3, pan, t: .06 }); },   // 창문 똑, 하면 대답
      cherry(k, pan) { voice(T, { f: note(7), f2: note(8), say: "ia", d: .16, v: .17, small: 1.6, pan: pan - .3 }); voice(T, { f: note(5), f2: note(6), say: "oa", d: .2, v: .17, small: 1.5, pan: pan + .3, t: .14 }); },
      two(k, pan) { voice(T, { f: note(4), say: "um", d: .22, v: .16, small: 1.2, pan }); voice(T, { f: note(2) * .995, say: "um", d: .3, v: .16, small: 1.05, pan, t: .18 }); },
      stack(k, pan) { for (let i = 0; i < 4; i++) voice(T, { f: note(k + i * 2), say: "ou", d: .13, v: .12, small: 1.3, pan, t: i * .085, a: .012 }); },                              // 아래에서 위로 층층이
      babies(k, pan) { voice(T, { f: note(9 + k), f2: note(8 + k), say: "ea", d: .3, v: .22, small: 1.8, pan, wob: .03 }); },
      line(k, pan) { voice(T, { f: note(k % 10, .5), f2: note(k % 10 + 1, .5), say: one(["ia", "oe", "ui"]), d: .13, v: .25, small: 1.55, pan, a: .012 }); },
      cactus(k, pan) { for (let i = 0; i < 6; i++) voice(T, { f: note(one([3, 5, 6, 8])) * R(.98, 1.02), say: one(["ao", "ue", "ia"]), d: .11, v: .09, small: 1.5, pan: pan + R(-.4, .4), t: i * R(.05, .08), a: .01 }); },   // 여럿이 수군수군
      mother(k, pan) { voice(T, { f: 98, f2: 82, say: "um", d: 1.3, v: .2, small: .85, pan, a: .14, wob: .02 }); tone(T, { f: 49, d: 1.2, v: .09, a: .15 }); blip(T, { t: .75, pan, f: 300 }); },
      eyes(k, pan) { voice(T, { f: 123, f2: 146, say: "uo", d: .9, v: .24, small: .95, pan, a: .1 }); [9, 12, 14].forEach((n, i) => tone(T, { f: note(n) * 1.006, d: .5, v: .05, pan, t: .3 + i * .09 })); },
      teapot(k, pan) { for (let i = 0; i < 11; i++) blip(T, { t: i * R(.045, .07), f: 330 + i * 42, pan, v: .12 }); wind(T, { f: 900, f2: 1700, q: 3, d: .6, v: .04, a: .1, pan }); },      // 쪼르르
      crow(k, pan) { for (let i = 0; i < 2; i++) { voice(T, { f: 150, f2: 112, say: "ao", d: .24, v: .22, small: 1, pan, t: i * .27, a: .02, wob: .09 }); wind(T, { f: 1100, f2: 700, q: 2.5, d: .2, v: .07, pan, t: i * .27 }); } },
      // 식물
      leaf(k, pan) { for (let i = 0; i < 6; i++) wind(T, { f: R(1800, 3600), q: 1.5, d: R(.04, .1), v: R(.07, .15), pan: pan + R(-.3, .3), t: i * R(.03, .06) }); tone(T, { f: note(11), d: .3, v: .04, pan, t: .1 }); },
      vine(k, pan) { const f = R(150, 230); tone(T, { f, f2: f * R(1.6, 2.2), d: .4, v: .13, type: "triangle", pan, a: .05, wob: .05 }); tone(T, { f: f * 2.02, f2: f * 3.1, d: .3, v: .04, pan, t: .05, a: .04 }); },   // 쭈욱 늘어나는 덩굴
      flower(k, pan) { [5, 7, 9, 12].forEach((n, i) => tone(T, { f: note(n) * R(.994, 1.006), d: .7, v: .06, pan: pan + i * .12 - .2, t: i * .055, a: .01 })); },
      coral(k, pan) { for (let i = 0; i < 8; i++) blip(T, { t: i * R(.03, .07), pan: pan + R(-.3, .3), v: .11 }); },
      shell(k, pan) { wind(T, { f: 380, f2: 900, q: .8, d: 1.2, v: .13, a: .4, pan }); voice(T, { f: note(0), f2: note(1), say: "uo", d: .8, v: .1, small: 1, pan, t: .2, a: .2 }); },
      bones(k, pan) { for (let i = 0; i < 5; i++) tone(T, { f: note(one([5, 6, 8, 10, 11])), d: .07, v: .1, type: "triangle", pan: pan + R(-.3, .3), t: i * R(.05, .08), a: .003 }); },                 // 막대기 도로록
    };
    cry.rays = cry.bones; cry.crowall = cry.crow;
    for (const [k, [say, n, s]] of Object.entries(small)) cry[k] = (i, pan) => { voice(T, { f: note(n), f2: note(n + 1), say, d: .34, v: .27, small: s, pan }); if (n % 2) voice(T, { f: note(n + 2), say: say[1], d: .16, v: .13, small: s, pan, t: .27 }); };

    /* --- 빨간 기호: 모양대로 소리도 퍼져요 --- */
    const G = bus.sign, act = {
      sign(forms, count, on, pan) {
        const base = Math.min(count, 5), f = 300 - base * 22; on ? tone(G, { f, f2: f * 2.3, d: .16, v: .24, pan }) : tone(G, { f: f * 2, f2: f * .8, d: .18, v: .17, pan });   // 퐁 / 뽁
        if (!on) return;
        for (let i = 1; i < base; i++) tone(G, { f: f * (1 + i * .25), f2: f * (2.2 + i * .4), d: .11, v: .13, pan, t: i * .06 });
        if (forms.includes("+")) [0, 4, 7, 11].forEach((n, i) => tone(G, { f: note(3) * 2 ** (n / 12), d: .3, v: .08, type: "triangle", pan: i % 2 ? .8 : -.8, t: .08 + i * .07 }));      // 양옆으로
        if (forms.includes("x")) [0, 6, 1, 8].forEach((n, i) => tone(G, { f: note(4) * 2 ** (n / 12), f2: note(4) * 2 ** ((n - 1) / 12), d: .32, v: .07, type: "triangle", pan: i % 2 ? .7 : -.7, t: .08 + i * .085, wob: .02 }));   // 비스듬하고 기묘하게
      },
      big(on, w, pan) { const f = 260 - Math.min(w, 140) * 1.1; tone(G, { f, f2: on ? f * 1.9 : f * .6, d: .5, v: .3, pan, a: .012 }); tone(G, { f: f * .5, d: .7, v: .16, pan, a: .02 }); if (on) for (let i = 0; i < 6; i++) blip(bus.bubble, { t: .1 + i * R(.05, .09), pan, f: 300 + i * 70, v: .14 }); },   // 큰 열매: 둥—
      step(k, hue, pan) { tone(G, { f: note(k + hue % 5, .5), d: .09, v: .07, pan, a: .004 }); },          // 한 칸 퍼질 때마다
      bite(pan) { tone(G, { f: R(500, 760), f2: R(260, 340), d: .05, v: .09, pan, a: .003 }); },            // 점선 냠
      swish(dir) { wind(G, { f: 300, f2: 1300, q: .9, d: .7, v: .09, a: .25, pan: dir * .5 }); for (let i = 0; i < 5; i++) blip(bus.bubble, { t: .15 + i * R(.05, .1), pan: dir * (i / 3 - .6), v: .1 }); },
    };

    /* --- 배경: 다섯 층 --- */
    const lay = { water: amp(0, bus.water), sea: amp(0, bus.sea) }, hum = [];
    for (const [m, v, det] of [[1, .5, 0], [1.5, .2, 4], [2.01, .16, -7], [2.99, .05, 9]]) { const o = ac.createOscillator(), a = amp(v), l = ac.createOscillator(), g = amp(v * .55, a.gain); o.frequency.value = 73 * m; o.detune.value = det; l.frequency.value = R(.05, .16); l.connect(g); o.connect(a); a.connect(lay.water); o.start(); l.start(); hum.push([o, m]); }
    { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), l = ac.createOscillator(); s.buffer = hiss; s.loop = true; b.type = "lowpass"; b.frequency.value = 420; l.frequency.value = .11; l.connect(amp(190, b.frequency)); s.connect(b); b.connect(amp(.12, lay.water)); s.start(); l.start(); }
    { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = amp(.5), l = ac.createOscillator(); s.buffer = hiss; s.loop = true; b.type = "bandpass"; b.Q.value = .7; b.frequency.value = 620; l.frequency.value = .085; l.connect(amp(.42, v.gain)); l.connect(amp(260, b.frequency)); s.connect(b); b.connect(v); v.connect(lay.sea); s.start(); l.start(); }
    const next = { bubble: 0, stray: 0, mumble: 3, toy: 2 };
    let tune = 0;
    // 화면에 보이는 것에 따라 층의 크기를 정해요. see = { page, plants, crow, shell, grid, friends }
    function ambient(see, ahead = .4) {
      const t = now(), glide = (p, v) => p.setTargetAtTime(v, t, 1.2);
      root = ROOTS[see.page % ROOTS.length]; hum.forEach(([o, m]) => glide(o.frequency, 73.4 * 2 ** (root / 12) * m));
      glide(lay.water.gain, .1 + see.crow * .07); glide(lay.sea.gain, .02 + see.shell * .16);
      const due = (k, gap) => { if (next[k] > t + ahead) return null; const w = Math.max(0, next[k] - t); next[k] = Math.max(t, next[k]) + gap; return w; };
      let w;
      while ((w = due("bubble", R(1.1, 3.4) / (.7 + see.plants * .18))) != null) { const n = 3 + Math.random() * 7 | 0, f = R(240, 620), pan = R(-.8, .8); let s = w; for (let i = 0; i < n; i++) { blip(bus.bubble, { t: s, f: f * (1 + i * R(.02, .12)), pan: pan + i * .05, v: .17 }); s += R(.05, .13); } }   // 뽀글뽀글
      while ((w = due("stray", R(.35, 1.5))) != null) blip(bus.bubble, { t: w, v: .08, f: R(180, 1100) });
      while ((w = due("mumble", R(4, 9) / (1 + see.friends * .5))) != null) { let s = w; const f = note(one([-3, -1, 0, 2])), pan = R(-.7, .7); for (let i = 0, n = 2 + Math.random() * 4 | 0; i < n; i++) { const d = R(.12, .32); voice(bus.mumble, { f: f * R(.88, 1.2), f2: f * R(.8, 1.25), say: one(["mo", "um", "ou", "mu", "eo"]), d, v: .055, small: 1.15, pan, t: s, wob: .03 }); s += d * .85; } }   // 웅얼웅얼
      while ((w = due("toy", R(.32, .36) * one([1, 1, 2, 2, 3]))) != null) { tune = (tune + one([1, 1, 2, -1, -3, 0]) + 20) % 10; if (Math.random() < .3 + see.grid * .4) { const f = note(tune, 1) * 2 ** (R(-28, 22) / 1200); tone(bus.toy, { f, d: .9, v: .035, pan: R(-.6, .6), t: w, a: .004 }); tone(bus.toy, { f: f * 2.76, d: .25, v: .008, t: w, a: .003 }); } }   // 조금 틀어진 태엽
    }
    return { ac, out, cry, act, ambient };
  }

  /* --- 켜고 끄기: 브라우저는 첫 클릭 전에 소리를 막아요. 그래서 처음 누를 때 시작돼요 --- */
  let s = null, on = true, see = { page: 0, plants: 2, crow: 1, shell: 0, grid: 1, friends: 0 }, last = {}, busy = 0;
  try { on = localStorage.getItem("chorong-sound") !== "off"; } catch {}
  const btn = document.querySelector("#sound"), paint = () => btn && (btn.setAttribute("aria-pressed", !!s && on), btn.setAttribute("aria-label", s && on ? "소리 끄기" : "소리 켜기"));
  const level = () => s && s.out.gain.setTargetAtTime(on ? .85 * MIX.all : 0, s.ac.currentTime, on ? .5 : .08);
  function start() {
    if (!s) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; s = make(new AC()); setInterval(() => { if (on && !document.hidden && s.ac.state === "running") s.ambient(see); }, 180); }
    if (s.ac.state !== "running") s.ac.resume(); level(); paint();
  }
  function set(v) { on = v; try { localStorage.setItem("chorong-sound", on ? "on" : "off"); } catch {} on ? start() : (level(), paint()); }
  const wake = e => { if (on && !(e.target.closest && e.target.closest("#sound"))) start(); };
  for (const e of ["pointerup", "click", "keydown"]) addEventListener(e, wake);
  btn && btn.addEventListener("click", () => set(!(s && on)));
  addEventListener("keydown", e => { if (e.key === "m" || e.key === "M" || e.key === "ㅡ") set(!(s && on)); });
  document.addEventListener("visibilitychange", () => { if (s) document.hidden ? s.ac.suspend() : on && s.ac.resume(); });
  paint();
  // 같은 소리가 너무 촘촘히 겹치지 않게 gap(1000 = 1초) 만큼 띄워요
  function play(group, name, args = [], gap = 60) {
    if (!s || !on || s.ac.state !== "running") return; const t = performance.now(), k = group + name; if (t - (last[k] || -1e9) < gap) return; last[k] = t;
    const f = s[group][name]; f && f(...args);
  }
  return { make, play, look: v => see = v, get running() { return !!s && on && s.ac.state === "running"; }, get graph() { return s; } };
})();
