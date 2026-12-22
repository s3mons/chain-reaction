// กติกาและสถานะเกมทั้งหมด ไม่มีการวาดหรืออ่านปุ่มในไฟล์นี้
// ค่าเริ่มต้นและเพดานของความสามารถระเบิด index คือระดับที่อัปเกรดแล้ว
const FUSES = [2, 1.7, 1.4, 1.1];            // วินาทีก่อนระเบิดทำงาน
const STAT_CAP = { bomb: 4, range: 4, fuse: 3 }; // เพิ่มจากค่าเริ่มต้นได้สูงสุดกี่ระดับ
const MAX_HP = 3;
const PADS = 3, PAD_ITEMS = 2, PAD_WAIT = 15; // จุดเกิดไอเทมต่อด่าน, จำนวนไอเทมต่อจุด, เวลารอชิ้นถัดไป
const COMBO_TIME = 1.4, BRIDGE_TIME = 9, FREEZE_TIME = 4;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const EL = {
  fire: { name: 'ไฟ', color: '#ff5a36' },
  ice: { name: 'น้ำแข็ง', color: '#4cc3ee' },
  elec: { name: 'ไฟฟ้า', color: '#9d63ff' },
};
const FOES = {
  s: { speed: 1.7, swim: false },
  r: { speed: 2.0, swim: true },
  e: { speed: 2.3, swim: false },
};

let G = null; // สถานะด่านปัจจุบัน
const emit = { sound() {}, end() {}, bomb() {}, coin() {} }; // main.js มาต่อเข้าทีหลัง

function newGame(level, index, perks = {}) {
  G = {
    level, index, time: 0, state: 'ready', endT: 0, shake: 0,
    tile: [], base: [], thaw: [], fx: [],
    bombs: [], foes: [], drops: [], pads: [], coins: 0, parts: [], texts: [], queue: [],
    el: level.els[0], used: 0, score: 0, best: 0, kills: 0,
    combo: { n: 0, base: 0, t: 0 }, banner: null, player: null,
  };
  level.map.forEach((row, y) => {
    G.tile.push([]); G.base.push([]); G.thaw.push([]); G.fx.push([]);
    [...row].forEach((ch, x) => {
      const t = { P: '.', s: '.', e: '.', S: 'p', O: 'o', I: 'i', r: 'w' }[ch] || ch;
      G.tile[y].push(t);
      G.base[y].push(t === 'i' ? 'w' : '.');
      G.thaw[y].push(Infinity);
      G.fx[y].push(null);
      if (ch === 'P') G.player = { ...mover(x, y), sx: x, sy: y, hp: MAX_HP, bomb: perks.bomb || 0, range: perks.range || 0, fuse: perks.fuse || 0, safe: 2, frozen: 0, face: 1, want: null };
      if ('sSOIre'.includes(ch)) {
        const kind = ch === 'r' || ch === 'e' ? ch : 's';
        G.foes.push({ ...mover(x, y), kind, frozen: 0, dir: null, seed: Math.random() * 9 });
      }
    });
  });
  // สุ่มจุดเกิดไอเทม อาจอยู่ใต้ลังก็ได้ ต้องทำลายลังก่อนไอเทมถึงจะโผล่
  const spots = [];
  G.tile.forEach((row, y) => row.forEach((t, x) => { if ((t === '.' || t === 'c') && x + y > 5) spots.push({ x, y }); }));
  for (let i = 0; i < PADS && spots.length; i++) {
    const [s] = spots.splice(Math.floor(Math.random() * spots.length), 1);
    G.pads.push({ ...s, left: PAD_ITEMS, at: 3 + Math.random() * 6 });
  }
}

const mover = (x, y) => ({ x, y, tx: x, ty: y, t: 1 });
const posOf = e => [e.x + (e.tx - e.x) * e.t, e.y + (e.ty - e.y) * e.t];
const cellOf = e => (e.t < 0.5 ? [e.x, e.y] : [e.tx, e.ty]);
const bombAt = (x, y) => G.bombs.find(b => b.x === x && b.y === y);
const isWater = t => t === 'w' || t === 'p';
const later = (delay, fn) => G.queue.push({ at: G.time + delay, fn });

// ---------- คอมโบ: ปฏิกิริยาที่เกิดต่อเนื่องกันนับเป็นลูกโซ่เดียว ----------
function react(label, x, y, pts, inc = 1) {
  const c = G.combo;
  c.n += inc; c.base += pts; c.t = COMBO_TIME;
  if (label) G.texts.push({ x, y, label, t: 0, n: inc ? c.n : 0 });
  if (inc) emit.sound('chain', c.n);
}

function bankCombo() {
  const c = G.combo;
  const gain = c.base * Math.max(1, c.n);
  G.score += gain;
  G.best = Math.max(G.best, c.n);
  if (c.n >= 2) G.banner = { text: `ลูกโซ่ ×${c.n}`, sub: `+${gain.toLocaleString()}`, t: 0 };
  G.combo = { n: 0, base: 0, t: 0 };
}

// ---------- ระเบิด ----------
function placeBomb() {
  if (G.state !== 'play') return;
  const p = G.player, [x, y] = cellOf(p);
  if (p.frozen > 0 || G.bombs.length >= 1 + p.bomb || bombAt(x, y) || G.tile[y][x] === 'w') return;
  G.bombs.push({ x, y, el: G.el, t: FUSES[p.fuse], fuse: FUSES[p.fuse], range: 1 + p.range });
  G.used++;
  emit.bomb();
  emit.sound('place');
}

function blastCells(x, y, range) {
  const out = [[x, y]];
  for (const [dx, dy] of DIRS) {
    for (let i = 1; i <= range; i++) {
      const cx = x + dx * i, cy = y + dy * i, t = G.tile[cy]?.[cx];
      if (!t || t === '#') break;
      out.push([cx, cy]);
      if (t === 'c' || t === 'k') break;
    }
  }
  return out;
}

function detonate(b, chained) {
  const i = G.bombs.indexOf(b);
  if (i < 0) return;
  G.bombs.splice(i, 1);
  if (chained) react('ระเบิดต่อ', b.x, b.y, 30);
  const once = {}; // กันไม่ให้ลูกเดียวนับปฏิกิริยาชนิดเดิมซ้ำหลายครั้ง
  for (const [x, y] of blastCells(b.x, b.y, b.range)) hitCell(x, y, b.el, once);
  G.shake = Math.max(G.shake, 0.22);
  emit.sound(b.el);
}

function setFx(x, y, el, dur) {
  const f = G.fx[y][x];
  if (f && f.el === el && f.t > dur) return;
  G.fx[y][x] = { el, t: dur, dur };
  spray(x, y, EL[el].color, 4);
}

function hitCell(x, y, el, once) {
  const t = G.tile[y][x];
  if (t === '#') return;
  const bomb = bombAt(x, y);
  if (bomb) later(0.12, () => detonate(bomb, true));

  if (el === 'ice') {
    if (t !== 'c' && t !== 'k') setFx(x, y, 'ice', 0.5);
    if (isWater(t)) {
      G.base[y][x] = t; G.tile[y][x] = 'i'; G.thaw[y][x] = G.time + BRIDGE_TIME;
      if (!once.freeze) { once.freeze = 1; react('แช่แข็งน้ำ', x, y, 5); }
    } else if (t === 'i' && G.thaw[y][x] !== Infinity) G.thaw[y][x] = G.time + BRIDGE_TIME;
    return;
  }

  if (t === 'k') { later(0.12, () => explodeKeg(x, y)); return; }
  if (t === 'c') { breakCrate(x, y); setFx(x, y, el, 0.45); return; }
  if (el === 'fire') {
    if (t === 'o') { ignite(x, y, once); return; }
    if (t === 'i') melt(x, y, once);
    if (t === 'p') { G.tile[y][x] = '.'; steam(x, y); }
    setFx(x, y, 'fire', 0.45);
  } else {
    if (isWater(t)) { shock(x, y, once); return; }
    setFx(x, y, 'elec', 0.45);
  }
}

// ---------- ปฏิกิริยาที่ลามต่อ ----------
function ignite(x, y, once) {
  if (G.tile[y][x] !== 'o') return;
  G.tile[y][x] = '.';
  setFx(x, y, 'fire', 1.1);
  if (!once.oil) { once.oil = 1; react('น้ำมันติดไฟ', x, y, 20); emit.sound('fire'); } else react('', x, y, 5, 0);
  spread(x, y, (nx, ny, t) => {
    if (t === 'o') ignite(nx, ny, once);
    else if (t === 'c') { breakCrate(nx, ny); setFx(nx, ny, 'fire', 0.5); }
    else if (t === 'i') melt(nx, ny, once);
  }, 0.08);
}

function shock(x, y, once) {
  const f = G.fx[y][x];
  if (!isWater(G.tile[y][x]) || (f && f.el === 'elec' && f.pool)) return;
  setFx(x, y, 'elec', 0.8);
  G.fx[y][x].pool = true;
  if (!once.pool) { once.pool = 1; react('ช็อตทั้งบ่อ', x, y, 20); } else react('', x, y, 3, 0);
  spread(x, y, (nx, ny, t) => { if (isWater(t)) shock(nx, ny, once); }, 0.05);
}

// ไฟและไฟฟ้าที่ลามไป จุดถังดินปืนและระเบิดที่อยู่ติดกันเหมือนกัน
function spread(x, y, fn, delay) {
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    later(delay, () => {
      const t = G.tile[ny][nx], b = bombAt(nx, ny);
      if (b) detonate(b, true);
      if (t === 'k') explodeKeg(nx, ny); else fn(nx, ny, t);
    });
  }
}

function explodeKeg(x, y) {
  if (G.tile[y][x] !== 'k') return;
  G.tile[y][x] = '.';
  react('ถังระเบิด', x, y, 50);
  const once = {};
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) hitCell(x + dx, y + dy, 'fire', once);
  G.shake = Math.max(G.shake, 0.4);
  spray(x, y, '#ffc247', 14);
  emit.sound('keg');
}

function melt(x, y, once) {
  if (G.tile[y][x] !== 'i') return;
  G.tile[y][x] = G.base[y][x];
  G.thaw[y][x] = Infinity;
  steam(x, y);
  if (!once.melt) { once.melt = 1; react('น้ำแข็งละลาย', x, y, 5); }
}

function breakCrate(x, y) {
  if (G.tile[y][x] !== 'c') return;
  G.tile[y][x] = '.';
  spray(x, y, '#b9793f', 9);
  react('', x, y, 10, 0);
  const coins = 1 + Math.floor(Math.random() * 3);
  G.coins += coins;
  emit.coin(coins);
  G.texts.push({ x, y, label: `+${coins}`, t: 0, n: 0, coin: true });
}

// ---------- ตัวละคร ----------
function canEnter(e, x, y, swim) {
  const t = G.tile[y]?.[x];
  if (!t || t === '#' || t === 'c' || t === 'k' || bombAt(x, y)) return false;
  return t !== 'w' || swim;
}

function advance(e, speed, dt, choose) {
  let rem = 0;
  if (e.t < 1) {
    e.t += speed * dt;
    if (e.t < 1) return;
    rem = e.t - 1;
    e.x = e.tx; e.y = e.ty; e.t = 1;
  }
  const d = choose();
  if (d) { e.tx = e.x + d[0]; e.ty = e.y + d[1]; e.t = rem; }
}

function hurt(drown) {
  const p = G.player;
  if (p.safe > 0 || G.state !== 'play') return;
  p.hp--; p.safe = 2; p.frozen = 0;
  G.shake = 0.35;
  spray(...cellOf(p), '#ffffff', 12);
  emit.sound('hurt');
  if (p.hp <= 0) { G.state = 'lost'; G.endT = 1.1; return; }
  if (drown) Object.assign(p, mover(p.sx, p.sy));
}

function stepPlayer(dt) {
  const p = G.player;
  p.safe = Math.max(0, p.safe - dt);
  if (p.frozen > 0) p.frozen -= dt;
  else advance(p, 5.2, dt, () => {
    const d = p.want;
    if (!d) return null;
    if (d[0]) p.face = d[0];
    return canEnter(p, p.x + d[0], p.y + d[1], false) ? d : null;
  });
  const [x, y] = cellOf(p), f = G.fx[y][x];
  if (G.tile[y][x] === 'w') {
    // จมน้ำต้องย้ายกลับจุดเกิดเสมอ แม้ยังอยู่ในช่วงอมตะ
    if (p.safe > 0) Object.assign(p, mover(p.sx, p.sy)); else hurt(true);
    return;
  }
  if (f?.el === 'ice') { if (p.frozen <= 0 && p.safe <= 0) { p.frozen = 1; p.safe = 1.6; emit.sound('ice'); } }
  else if (f) hurt();
  const i = G.drops.findIndex(d => d.x === x && d.y === y);
  if (i >= 0) {
    const [d] = G.drops.splice(i, 1);
    const label = { range: 'รัศมี +1', bomb: 'จำนวนระเบิด +1', fuse: 'ระเบิดไวขึ้น', heart: 'ฟื้นหัวใจ' }[d.kind];
    if (d.kind === 'heart') p.hp = Math.min(MAX_HP, p.hp + 1);
    else p[d.kind] = Math.min(STAT_CAP[d.kind], p[d.kind] + 1);
    d.pad.at = G.time + PAD_WAIT;
    G.texts.push({ x, y, label, t: 0, n: 0 });
    emit.sound('pick');
  }
}

// สุ่มเฉพาะไอเทมที่ตอนนี้ใช้ได้จริง เช่น ไม่ให้หัวใจถ้าเลือดเต็ม
function stepPads() {
  const p = G.player;
  for (const pad of G.pads) {
    if (!pad.left || G.time < pad.at || G.tile[pad.y][pad.x] !== '.' || G.drops.some(d => d.pad === pad)) continue;
    const kinds = Object.keys(STAT_CAP).filter(k => p[k] < STAT_CAP[k]);
    if (p.hp < MAX_HP) kinds.push('heart', 'heart');
    if (!kinds.length) continue;
    pad.left--;
    G.drops.push({ x: pad.x, y: pad.y, pad, kind: kinds[Math.floor(Math.random() * kinds.length)] });
    spray(pad.x, pad.y, '#ffd257', 8);
  }
}

function kill(e, label, pts) {
  G.foes.splice(G.foes.indexOf(e), 1);
  G.kills++;
  const [x, y] = cellOf(e);
  react(label, x, y, pts);
  spray(x, y, { s: '#5fc24a', r: '#ff8a5c', e: '#ffc247' }[e.kind], 14);
  emit.sound('kill');
}

function stepFoe(e, dt) {
  const def = FOES[e.kind], p = G.player;
  if (e.frozen > 0) e.frozen -= dt;
  else {
    // ระเบิดถูกวางขวางหน้าระหว่างก้าว: หันกลับช่องเดิม ไม่เดินทะลุ
    if (e.t < 1 && bombAt(e.tx, e.ty) && !bombAt(e.x, e.y)) {
      [e.x, e.y, e.tx, e.ty, e.t] = [e.tx, e.ty, e.x, e.y, 1 - e.t];
      e.dir = [e.tx - e.x, e.ty - e.y];
    }
    advance(e, def.speed, dt, () => {
      const opts = DIRS.filter(d => canEnter(e, e.x + d[0], e.y + d[1], def.swim) && !G.fx[e.y + d[1]][e.x + d[0]]);
      if (!opts.length) return bombAt(e.x, e.y) ? null : (e.dir = null);
      // ยืนทับช่องระเบิดพอดี: ออกได้เฉพาะทางที่เดินเข้ามา
      if (e.dir && bombAt(e.x, e.y)) {
        const back = opts.find(d => d[0] === -e.dir[0] && d[1] === -e.dir[1]);
        if (back) e.dir = back;
        return back || null;
      }
      const dist = d => Math.abs(e.x + d[0] - p.x) + Math.abs(e.y + d[1] - p.y);
      if (Math.random() < 0.3) return (e.dir = opts.sort((a, b) => dist(a) - dist(b))[0]);
      if (e.dir && opts.includes(e.dir) && Math.random() < 0.65) return e.dir;
      return (e.dir = opts[Math.floor(Math.random() * opts.length)]);
    });
  }

  const [x, y] = cellOf(e), f = G.fx[y][x];
  if (G.tile[y][x] === 'w' && !def.swim) return kill(e, 'จมน้ำ', 120);
  if (f?.el === 'ice') {
    if (e.kind === 'e') return kill(e, 'ดับไฟ', 100);
    if (e.frozen <= 0) react('แช่แข็ง', x, y, 20);
    e.frozen = FREEZE_TIME;
  } else if (f) {
    if (e.frozen > 0) return kill(e, 'แตกละเอียด', 200);
    if (f.el === 'elec' || e.kind === 's') return kill(e, f.el === 'elec' ? 'ช็อต' : 'ไหม้', 100);
  }
  const [ax, ay] = posOf(e), [bx, by] = posOf(p);
  if (e.frozen <= 0 && Math.hypot(ax - bx, ay - by) < 0.6) hurt();
}

// ---------- เอฟเฟกต์ภาพ ----------
function spray(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, s = 0.8 + Math.random() * 2.6;
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.8, t: 0, life: 0.35 + Math.random() * 0.35, r: 2 + Math.random() * 4, color });
  }
}
function steam(x, y) {
  for (let i = 0; i < 5; i++) G.parts.push({ x: x + Math.random() * 0.6 - 0.3, y, vx: 0, vy: -0.9 - Math.random(), t: 0, life: 0.9, r: 7, color: '#ffffff' });
}

// ---------- หนึ่งก้าวเวลา ----------
function step(dt) {
  if (G.state === 'ready' || G.state === 'done') return;
  G.time += dt;
  G.shake = Math.max(0, G.shake - dt);

  for (const row of G.fx) for (let x = 0; x < COLS; x++) if (row[x] && (row[x].t -= dt) <= 0) row[x] = null;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (G.tile[y][x] === 'i' && G.time >= G.thaw[y][x]) { G.tile[y][x] = G.base[y][x]; G.thaw[y][x] = Infinity; }
  }

  const due = G.queue.filter(q => q.at <= G.time);
  if (due.length) { G.queue = G.queue.filter(q => q.at > G.time); due.forEach(q => q.fn()); }
  for (const b of [...G.bombs]) {
    if (G.tile[b.y][b.x] === 'w') G.bombs.splice(G.bombs.indexOf(b), 1);
    else if ((b.t -= dt) <= 0) detonate(b, false);
  }

  stepPads();
  if (G.state === 'play') stepPlayer(dt);
  for (const e of [...G.foes]) stepFoe(e, dt);

  if (G.combo.t > 0 && (G.combo.t -= dt) <= 0) bankCombo();
  if (G.banner && (G.banner.t += dt) > 1.8) G.banner = null;
  for (const q of G.parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; }
  G.parts = G.parts.filter(q => q.t < q.life);
  for (const q of G.texts) q.t += dt;
  G.texts = G.texts.filter(q => q.t < 1.1);

  // ชนะเมื่อศัตรูหมดและลูกโซ่จบแล้ว คะแนนชุดสุดท้ายจึงถูกนับครบ
  if (G.state === 'play' && !G.foes.length && G.combo.t <= 0 && !G.queue.length) { G.state = 'won'; G.endT = 0.7; }
  if ((G.state === 'won' || G.state === 'lost') && (G.endT -= dt) <= 0) {
    const won = G.state === 'won';
    if (G.combo.t > 0) bankCombo();
    G.state = 'done';
    emit.end(won);
  }
}
