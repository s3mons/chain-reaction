// วาดสถานะเกม G ลง canvas หน่วยวาดคือ 48 ต่อหนึ่งช่องเสมอ แล้วค่อยย่อขยายตามจอ
const U = 48;
const cv = document.getElementById('board'), c = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function fitCanvas() {
  const w = Math.floor(cv.clientWidth * Math.min(devicePixelRatio || 1, 2) / COLS) * COLS; // ช่องละจำนวนเต็มพิกเซล
  if (w && cv.width !== w) { cv.width = w; cv.height = w * ROWS / COLS; }
}

const rr = (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const el = (x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
const line = (pts, color, w) => {
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = 'round';
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
};
const at = (x, y, fn) => { c.save(); c.translate(x * U + U / 2, y * U + U / 2); fn(); c.restore(); };
const hash = (x, y) => (x * 7 + y * 13) % 5;

function drawTile(x, y, t) {
  const X = x * U, Y = y * U, T = G.time;
  c.fillStyle = (x + y) % 2 ? '#f6e3c4' : '#efd6b0';
  c.fillRect(X, Y, U, U);
  if (t === '#') {
    c.fillStyle = '#164a4e'; c.fillRect(X, Y, U, U);
    rr(X + 1, Y + 1, U - 2, U - 11, 6, '#2f8584');
    rr(X + 5, Y + 4, U - 10, 5, 3, '#4ba6a1');
    return;
  }
  // ของเหลวเชื่อมกันเป็นผืนเดียว มุมมนเฉพาะด้านที่เป็นขอบ
  if ('owpi'.includes(t)) {
    const same = (dx, dy) => {
      const n = G.tile[y + dy]?.[x + dx];
      return t === 'o' ? n === 'o' : 'wpi'.includes(n || '#');
    };
    const l = same(-1, 0), r = same(1, 0), u = same(0, -1), d = same(0, 1);
    const m = 3, R = 15, x0 = l ? 0 : m, x1 = r ? 0 : m, y0 = u ? 0 : m, y1 = d ? 0 : m;
    const rad = [l || u ? 0 : R, r || u ? 0 : R, r || d ? 0 : R, l || d ? 0 : R];
    rr(X + x0, Y + y0, U - x0 - x1, U - y0 - y1, rad, { o: '#33203f', w: '#1f86cf', p: '#7cc8ec', i: '#d3f5ff' }[t]);
    const sway = calm.matches ? 0 : Math.sin(T * 1.6 + x + y) * 3;
    if (t === 'o') {
      c.globalAlpha = 0.75;
      el(X + 17 + hash(x, y) * 2, Y + 17, 8, 3.5, '#7a4d8f');
      el(X + 31, Y + 33 - hash(y, x), 5, 2.2, '#4f8f8c');
      c.globalAlpha = 1;
    } else if (t === 'w' || t === 'p') {
      const k = t === 'w' ? '#6dc0f2' : '#c4ebfa';
      line([[X + 9 + sway, Y + 16], [X + 15 + sway, Y + 13], [X + 21 + sway, Y + 16]], k, 2.5);
      line([[X + 26 - sway, Y + 33], [X + 32 - sway, Y + 30], [X + 38 - sway, Y + 33]], k, 2.5);
    } else {
      line([[X + 12, Y + 20], [X + 22, Y + 10]], '#ffffff', 4);
      line([[X + 20, Y + 24], [X + 28, Y + 16]], '#ffffff', 2.5);
      const left = G.thaw[y][x] - T;
      if (left < 3) line([[X + 8, Y + 30], [X + 20, Y + 26], [X + 24, Y + 36], [X + 40, Y + 28]], '#3f94bd', 2.5);
      if (left < 1.5) line([[X + 30, Y + 6], [X + 26, Y + 18], [X + 36, Y + 30], [X + 30, Y + 43]], '#3f94bd', 2.5);
    }
  }
  if (t === 'c') {
    rr(X + 4, Y + 8, U - 8, U - 10, 5, '#7f4d23');
    rr(X + 4, Y + 4, U - 8, U - 13, 5, '#c98a4b');
    line([[X + 10, Y + 10], [X + 38, Y + 33]], '#9c6330', 5);
    c.strokeStyle = '#9c6330'; c.lineWidth = 3; c.strokeRect(X + 8, Y + 8, U - 16, U - 21);
  }
  if (t === 'k') {
    el(X + 24, Y + 41, 16, 5, '#00000030');
    rr(X + 9, Y + 6, 30, 36, 9, '#b3202c');
    rr(X + 12, Y + 6, 9, 36, 6, '#de4247');
    c.fillStyle = '#4b2a2a'; c.fillRect(X + 9, Y + 13, 30, 4); c.fillRect(X + 9, Y + 32, 30, 4);
    el(X + 24, Y + 24.5, 6.5, 6.5, '#ffd257');
    c.fillStyle = '#4b2a2a'; c.beginPath(); c.moveTo(X + 24, Y + 19); c.lineTo(X + 28, Y + 28); c.lineTo(X + 20, Y + 28); c.fill();
  }
}

function drawFx(x, y, f) {
  const k = Math.min(1, f.t / 0.25), T = G.time;
  at(x, y, () => {
    c.globalAlpha = k;
    if (f.el === 'fire') {
      const w = calm.matches ? 0 : Math.sin(T * 22 + x * 2 + y) * 3;
      for (const [s, col] of [[1, '#ff4f2e'], [0.7, '#ff9a2e'], [0.4, '#ffe36b']]) {
        c.fillStyle = col; c.beginPath();
        c.moveTo(w * s, -27 * s); c.quadraticCurveTo(27 * s, -4, 21 * s, 14 * s);
        c.quadraticCurveTo(0, 32 * s, -21 * s, 14 * s); c.quadraticCurveTo(-27 * s, -4, w * s, -27 * s); c.fill();
      }
    } else if (f.el === 'ice') {
      el(0, 0, 21, 21, '#a9e8fbaa');
      for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); line([[0, -20], [0, 20]], '#ffffff', 4); }
    } else {
      rr(-24, -24, 48, 48, 4, '#b48cffaa');
      const s = calm.matches ? 1 : Math.floor(T * 14 + x + y) % 2 ? 1 : -1;
      line([[-24, -6 * s], [-9, 7 * s], [0, -10 * s], [10, 9 * s], [24, -4 * s]], '#5a22c9', 7);
      line([[-24, -6 * s], [-9, 7 * s], [0, -10 * s], [10, 9 * s], [24, -4 * s]], '#fff27a', 3.5);
    }
  });
}

function symbol(kind, s, color) {
  c.save(); c.scale(s, s);
  if (kind === 'fire') { c.fillStyle = color; c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(9, 0, 5, 6); c.quadraticCurveTo(0, 10, -5, 6); c.quadraticCurveTo(-9, 0, 0, -8); c.fill(); }
  if (kind === 'ice') for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); line([[0, -7], [0, 7]], color, 2.6); }
  if (kind === 'elec') { c.fillStyle = color; c.beginPath(); [[2, -9], [-6, 2], [-1, 2], [-3, 9], [6, -2], [1, -2]].forEach(p => c.lineTo(...p)); c.fill(); }
  c.restore();
}

function drawBomb(b) {
  at(b.x, b.y, () => {
    el(0, 17, 15, 4, '#00000030');
    const s = 1 + (calm.matches ? 0 : Math.sin((b.fuse - b.t) ** 2 * 7) * 0.07);
    c.scale(s, s);
    line([[7, -12], [11, -19], [17, -19]], '#6b4a2a', 3.5);
    if (b.t > 0) el(17, -19, 4, 4, Math.floor(b.t * 12) % 2 ? '#fff27a' : '#ff7a2e');
    el(0, 2, 16, 16, '#1b2430');
    el(0, 2, 12.5, 12.5, EL[b.el].color);
    c.translate(0, 2); symbol(b.el, 0.95, '#ffffff');
  });
}

const eyes = (dx, y, r, look = 0) => {
  for (const s of [-1, 1]) { el(s * dx, y, r, r * 1.15, '#ffffff'); el(s * dx + look, y + 0.6, r * 0.5, r * 0.6, '#1b2430'); }
};

function drawFoe(e) {
  const [x, y] = posOf(e), T = e.frozen > 0 || calm.matches ? 0 : G.time + e.seed;
  const look = e.t < 1 ? (e.tx - e.x) * 1.8 : 0, sw = Math.sin(T * 7);
  at(x, y, () => {
    el(0, 17, 15, 4, '#00000028');
    if (e.kind === 's') {
      c.save(); c.translate(0, 16); c.scale(1 + sw * 0.06, 1 - sw * 0.08);
      c.fillStyle = '#3f9a33'; c.beginPath(); c.moveTo(-17, 0); c.bezierCurveTo(-19, -34, 19, -34, 17, 0); c.quadraticCurveTo(0, 5, -17, 0); c.fill();
      c.fillStyle = '#73d35b'; c.beginPath(); c.moveTo(-14, -4); c.bezierCurveTo(-15, -31, 13, -31, 13, -6); c.quadraticCurveTo(0, 0, -14, -4); c.fill();
      el(-6, -20, 3.5, 2.2, '#c6f5b0');
      eyes(5.5, -11, 4.2, look);
      c.restore();
    } else if (e.kind === 'r') {
      for (const s of [-1, 1]) {
        line([[s * 10, 8], [s * 18, 14 + sw * 2]], '#b8431f', 3.5); line([[s * 9, 11], [s * 13, 18 - sw * 2]], '#b8431f', 3.5);
        line([[s * 12, 0], [s * 18, -8]], '#b8431f', 4);
        el(s * 18, -12 + sw, 6, 6, '#f0673a'); c.fillStyle = '#7d2a11'; c.beginPath(); c.moveTo(s * 18, -11 + sw); c.lineTo(s * 15, -19 + sw); c.lineTo(s * 21, -19 + sw); c.fill();
      }
      el(0, 4, 16, 11, '#d14d25'); el(0, 2, 14, 8.5, '#ff8455');
      eyes(5, -5, 4, look);
      line([[-3, 6], [0, 7.5], [3, 6]], '#7d2a11', 2);
    } else {
      const f = Math.sin(T * 13) * 3;
      c.fillStyle = '#ff6a2b'; c.beginPath(); c.moveTo(f, -24); c.quadraticCurveTo(7, -12, 13, -14); c.quadraticCurveTo(22, 14, 0, 16); c.quadraticCurveTo(-22, 14, -13, -14); c.quadraticCurveTo(-6, -11, f, -24); c.fill();
      el(0, 4, 11, 10, '#ffc247'); eyes(4.5, 2, 3.6, look);
      line([[-8, -5], [-2, -2]], '#8d2a08', 2.5); line([[8, -5], [2, -2]], '#8d2a08', 2.5);
    }
    if (e.frozen > 0) iceBlock();
  });
}
function iceBlock() {
  rr(-20, -22, 40, 42, 8, '#8fdcf8a8');
  line([[-13, -8], [-4, -17]], '#ffffff', 3.5);
}

function drawPlayer() {
  const p = G.player;
  if (G.state === 'lost' || p.hp <= 0) return;
  if (p.safe > 0 && p.frozen <= 0 && !calm.matches && Math.floor(G.time * 10) % 2) return;
  const [x, y] = posOf(p), walk = p.t < 1 ? Math.sin(G.time * 20) : 0;
  at(x, y, () => {
    el(0, 18, 13, 4, '#00000030');
    c.scale(p.face, 1);
    el(-6, 16 + walk * 2, 5, 3.6, '#3a2418'); el(6, 16 - walk * 2, 5, 3.6, '#3a2418');
    rr(-11, -3, 22, 19, 8, '#e8433a');           // เสื้อ
    rr(-11, 6, 22, 4, 0, '#3a2418');
    rr(-13, -1, 5, 11, 3, '#f7c49b'); rr(8, -1, 5, 11, 3, '#f7c49b');
    el(0, -9, 14, 12.5, '#f7c49b');              // หน้า
    c.fillStyle = '#5b3420'; c.beginPath(); c.arc(0, -11, 14.5, Math.PI, 0); c.quadraticCurveTo(0, -17, -14.5, -11); c.fill();
    rr(-14, -14, 28, 4, 1, '#3a2418');           // แว่นช่าง
    for (const s of [-5, 6]) { el(s, -11, 5.8, 5.5, '#ffc93d'); el(s, -11, 4, 3.8, '#d9f6ff'); el(s + 1.3, -10.6, 1.8, 2.2, '#1b2430'); }
    line([[0, -3], [4, -2.6]], '#8d4a2e', 2);
    if (p.frozen > 0) iceBlock();
  });
}

function drawDrop(d) {
  at(d.x, d.y, () => {
    c.translate(0, calm.matches ? 0 : Math.sin(G.time * 4) * 2);
    rr(-15, -15, 30, 30, 9, '#1b2430'); rr(-12.5, -12.5, 25, 25, 7, '#ffffff');
    if (d.kind === 'range') symbol('fire', 1, '#ff5a36');
    if (d.kind === 'bomb') { el(0, 2, 7.5, 7.5, '#1b2430'); line([[4, -5], [7, -9]], '#1b2430', 2.5); }
    if (d.kind === 'fuse') { el(0, 0, 9, 9, '#9d63ff'); el(0, 0, 6.5, 6.5, '#ffffff'); line([[0, -4], [0, 0], [3, 2]], '#1b2430', 2.2); }
    if (d.kind === 'heart') { c.fillStyle = '#e8433a'; c.beginPath(); c.moveTo(0, 8); c.bezierCurveTo(-15, -3, -6, -12, 0, -4); c.bezierCurveTo(6, -12, 15, -3, 0, 8); c.fill(); }
  });
}

function label(str, x, y, size, fill) {
  c.font = `600 ${size}px Mitr, "Leelawadee UI", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const half = c.measureText(str).width / 2 + 6;
  x = Math.max(half, Math.min(COLS * U - half, x));
  c.lineWidth = size * 0.28; c.strokeStyle = '#1b2430'; c.strokeText(str, x, y);
  c.fillStyle = fill; c.fillText(str, x, y);
}

function draw() {
  fitCanvas();
  const k = cv.width / (COLS * U);
  const s = calm.matches ? 0 : G.shake * 14;
  c.setTransform(k, 0, 0, k, (Math.random() - 0.5) * s * k, (Math.random() - 0.5) * s * k);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y, G.tile[y][x]);

  // รัศมีของระเบิดที่วางแล้วเป็นพื้นสี ส่วนกรอบเส้นประคือถ้าวางลูกถัดไปตรงนี้
  for (const b of G.bombs) for (const [x, y] of blastCells(b.x, b.y, b.range)) {
    c.globalAlpha = 0.22 + (b.fuse - b.t) * 0.1; rr(x * U + 5, y * U + 5, U - 10, U - 10, 8, EL[b.el].color); c.globalAlpha = 1;
  }
  const p = G.player;
  if (G.state !== 'lost' && G.bombs.length < 1 + p.bomb) {
    c.strokeStyle = EL[G.el].color; c.lineWidth = 2.5; c.setLineDash([6, 6]); c.globalAlpha = 0.75;
    for (const [x, y] of blastCells(...cellOf(p), 1 + p.range)) { c.beginPath(); c.roundRect(x * U + 5, y * U + 5, U - 10, U - 10, 8); c.stroke(); }
    c.setLineDash([]); c.globalAlpha = 1;
  }

  // จุดเกิดไอเทมที่ยังมีของเหลือ ถ้ามีลังทับอยู่จะยังไม่เห็น
  for (const d of G.pads) if (G.tile[d.y][d.x] === '.' && (d.left || G.drops.some(q => q.pad === d))) at(d.x, d.y, () => {
    el(0, 0, 20, 20, '#d9a94e'); el(0, 0, 16, 16, '#fff1cf');
    c.rotate(calm.matches ? 0 : G.time * 0.8);
    c.strokeStyle = '#b9793f'; c.lineWidth = 3; c.setLineDash([7, 6]); c.beginPath(); c.arc(0, 0, 11, 0, 7); c.stroke(); c.setLineDash([]);
  });
  G.drops.forEach(drawDrop);
  G.bombs.forEach(drawBomb);
  [...G.foes].sort((a, b) => a.y - b.y).forEach(drawFoe);
  drawPlayer();
  G.fx.forEach((row, y) => row.forEach((f, x) => f && drawFx(x, y, f)));

  for (const q of G.parts) {
    c.globalAlpha = 1 - q.t / q.life;
    el(q.x * U + U / 2, q.y * U + U / 2, q.r, q.r, q.color);
  }
  c.globalAlpha = 1;
  for (const q of G.texts) {
    c.globalAlpha = Math.min(1, (1.1 - q.t) * 3);
    label(q.label + (q.n > 1 ? ` ×${q.n}` : ''), q.x * U + U / 2, q.y * U + 6 - q.t * 26, 17 + Math.min(q.n, 8), q.coin ? '#ffd257' : '#ffffff');
  }
  c.globalAlpha = 1;
  if (G.banner) {
    const b = G.banner, X = COLS * U / 2, Y = ROWS * U * 0.42;
    c.globalAlpha = Math.min(1, (1.8 - b.t) * 3);
    label(b.text, X, Y, 54, '#ffd257'); label(b.sub, X, Y + 48, 30, '#ffffff');
    c.globalAlpha = 1;
  }
}
